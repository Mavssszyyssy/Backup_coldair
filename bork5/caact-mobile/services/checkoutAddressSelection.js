import { resolveDeliveryPhone, validatePhone } from "../utils/authValidation";
import { validatePostalCodeForAddress } from "./postalCodeValidation";

export const getSavedDeliveryAddress = (user = {}, selectedAddressId = "") => {
  const addresses = Array.isArray(user?.addresses) ? user.addresses : [];
  const selected = selectedAddressId
    ? addresses.find((item) => String(item.id || item._id) === String(selectedAddressId))
    : null;
  const address = selected || addresses.find((item) => item.isDefault) || addresses[0];
  if (!address) return null;
  return { ...address, phone: resolveDeliveryPhone(address.phone, user?.phone) };
};

export const getCheckoutAddressIssue = (address) => {
  if (!address) return "Please add a delivery address to continue.";
  if (!String(address.name || "").trim()) return "Recipient name is required.";
  if (["region", "province", "city", "barangay", "street"].some((field) => !String(address[field] || "").trim())) {
    return "Complete the region, province, city, barangay, and street address.";
  }
  return validatePhone(address.phone) || validatePostalCodeForAddress(address);
};

export const checkoutFingerprint = ({ cartItems = [], address = {}, paymentMethod = "", customerId = "", branch = "" }) =>
  JSON.stringify({
    customerId: String(customerId || ""),
    branch: String(branch || "").trim().toLowerCase(),
    paymentMethod: String(paymentMethod || "").toLowerCase(),
    addressId: String(address.id || address._id || ""),
    address: [address.street, address.barangay, address.city, address.province, address.region, address.postalCode, address.phone]
      .map((value) => String(value || "").trim().toLowerCase()),
    items: cartItems
      .map((item) => ({
        id: String(item.id || item.productId || item.sku || ""),
        quantity: Number(item.quantity || 0),
        price: Number(item.price || 0),
      }))
      .sort((left, right) => left.id.localeCompare(right.id)),
  });

export const validateBranchCart = (cart, catalogue, branch) => {
  let branchOutOfStock = false;
  const activeItems = cart.map((cartItem) => {
    const product = catalogue.find((candidate) =>
      String(candidate.id) === String(cartItem.id) ||
      (cartItem.sku && String(candidate.sku) === String(cartItem.sku)));
    if (!product || !product.inStock) {
      branchOutOfStock = branchOutOfStock || Boolean(product);
      return null;
    }
    const requestedQuantity = Number(cartItem.quantity);
    if (!Number.isSafeInteger(requestedQuantity) || requestedQuantity < 1) {
      throw new Error("Each cart quantity must be a positive whole number.");
    }
    if (requestedQuantity > Number(product.stock || 0)) {
      throw new Error(`The ${branch} branch has only ${product.stock} unit(s) of ${product.name}. Reduce the cart quantity before checkout.`);
    }
    return { ...product, quantity: requestedQuantity };
  }).filter(Boolean);
  if (activeItems.length !== cart.length) {
    throw new Error(branchOutOfStock
      ? "This branch currently has no stock of this item"
      : "One or more cart items are not available from this branch. Review your cart before placing the order.");
  }
  return activeItems;
};
