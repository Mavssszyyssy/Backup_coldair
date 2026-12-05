import LoadingSkeleton from "../common/LoadingSkeleton";
import { Buildings, CheckCircle, Spinner } from "@phosphor-icons/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { apiRequest } from "../../config/api";
import { openOnlineCheckout } from "../../domain/checkout/openOnlineCheckout";
import { useCart } from "../../context/CartContext";
import { useUser } from "../../context/UserContext";
import { isFilipino, translateText } from "../../utils/customerI18n";
import { resolveConfiguredBranch } from "../../domain/branches/branchRouting";
import { validatePostalCodeForAddress } from "../../domain/location/postalCodeValidation";
import { canonicalizePhMobile, validateDeliveryPhone } from "../../utils/phMobileValidation";
import { consumePostRegistrationCheckoutIntent } from "../../domain/checkout/postRegistrationIntent";
import { buildCustomerOrder } from "../../domain/purchase/buildCustomerOrder";
import { computePurchaseTotals } from "../../domain/purchase/computePurchaseTotals";
import { DEFAULT_SERVICE_AREA_ID } from "../../domain/purchase/serviceAreas";
import { alertDialog, confirmDialog } from "../../utils/dialog";
import BoutiqueBox from "../common/boutique/BoutiqueBox";
import BoutiqueButton from "../common/boutique/BoutiqueButton";
import BoutiqueFooter from "../common/boutique/BoutiqueFooter";
import BoutiqueHeader from "../common/boutique/BoutiqueHeader";
import BoutiqueScreen from "../common/boutique/BoutiqueScreen";
import BoutiqueStack from "../common/boutique/BoutiqueStack";
import BoutiqueText from "../common/boutique/BoutiqueText";
import { BQ_COLORS, BQ_SHADOWS } from "../common/boutique/BoutiqueTheme";
import AddAddressModal from "./AddAddressModal";
import "./Checkout.css";
import DeliveryAddress from "./DeliveryAddress";
import OrderSummary from "./OrderSummary";
import PaymentMethod from "./PaymentMethod";

const PAYMENT_CONNECTION_TIMEOUT_MS = 30000;
const CHECKOUT_IDEMPOTENCY_STORAGE_KEY = "aeropulse_web_checkout_idempotency_v1";
const CHECKOUT_IDEMPOTENCY_TTL_MS = 30 * 60 * 1000;

const checkoutFingerprint = ({ cartItems = [], address = {}, paymentMethod = "" }) =>
  JSON.stringify({
    paymentMethod: String(paymentMethod || "").toLowerCase(),
    addressId: String(address.id || address._id || ""),
    address: [address.street, address.barangay, address.city, address.province, address.postalCode]
      .map((value) => String(value || "").trim().toLowerCase()),
    items: cartItems
      .map((item) => ({
        id: String(item.id || item.productId || item.sku || ""),
        quantity: Number(item.quantity || 0),
      }))
      .sort((left, right) => left.id.localeCompare(right.id)),
  });

const getCheckoutIdempotencyKey = (fingerprint, storageKey, online) => {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey) || "null");
    if (
      saved?.key &&
      saved.fingerprint === fingerprint &&
      (online || Date.now() - Number(saved.createdAt || 0) < CHECKOUT_IDEMPOTENCY_TTL_MS)
    ) return saved.key;
  } catch (_error) {
    // Checkout still works when browser storage is unavailable.
  }
  const key = `web_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  try {
    sessionStorage.setItem(
      storageKey,
      JSON.stringify({ key, fingerprint, createdAt: Date.now() }),
    );
  } catch (_error) {
    // The in-memory ref below remains a safe fallback for this page.
  }
  return key;
};

const clearCheckoutIdempotencyKey = (storageKey) => {
  try {
    sessionStorage.removeItem(storageKey);
  } catch (_error) {
    // Nothing else is required when session storage is unavailable.
  }
};

const getAddressIssue = (address) => {
  if (!address) return "";
  if (!address.name.trim()) return "Recipient name is required.";
  if (["region", "province", "city", "barangay", "street"].some((field) => !address[field].trim())) {
    return "Complete the region, province, city, barangay, and street address.";
  }
  return validateDeliveryPhone(address.phone) || validatePostalCodeForAddress(address);
};

const normalizeAddress = (address = {}) => ({
  id: String(address.id || address._id || ""),
  label: String(address.label || ""),
  type: String(address.type || "other"),
  name: String(address.name || ""),
  region: String(address.region || ""),
  regionCode: String(address.regionCode || ""),
  province: String(address.province || ""),
  provinceCode: String(address.provinceCode || ""),
  barangay: String(address.barangay || ""),
  submunicipalityCode: String(address.submunicipalityCode || ""),
  street: String(address.street || ""),
  city: String(address.city || ""),
  municipalityCode: String(address.municipalityCode || ""),
  postalCode: String(address.postalCode || ""),
  phone: canonicalizePhMobile(address.phone) || String(address.phone || "").trim(),
  isDefault: Boolean(address.isDefault),
});

const findBestSelectedAddress = (items, currentId = "") => {
  if (!Array.isArray(items) || items.length === 0) return null;
  if (currentId) {
    const current = items.find((item) => item.id === currentId);
    if (current) return current;
  }
  const defaultAddress = items.find((item) => item.isDefault);
  if (defaultAddress) return defaultAddress;
  return items[0];
};

function Checkout() {
  const { key, state } = useLocation();
  const buyNowItem = state?.buyNowItem;
  return <CheckoutForm key={buyNowItem ? key : "cart"} buyNowItem={buyNowItem} />;
}

function CheckoutForm({ buyNowItem }) {
  const navigate = useNavigate();
  const { cart, loading: cartLoading, clearCart, getCartTotal, updateQuantity, removeFromCart } = useCart();
  const isBuyNow = Boolean(buyNowItem);
  const storageKey = isBuyNow ? `${CHECKOUT_IDEMPOTENCY_STORAGE_KEY}:buy-now` : CHECKOUT_IDEMPOTENCY_STORAGE_KEY;
  const [buyNowQuantity, setBuyNowQuantity] = useState(() => buyNowItem?.quantity ?? 0);
  const checkoutItems = useMemo(() => {
    if (!isBuyNow) return cart;
    return buyNowQuantity > 0 ? [{ ...buyNowItem, quantity: buyNowQuantity }] : [];
  }, [buyNowItem, buyNowQuantity, cart, isBuyNow]);
  const { synchronizeAddresses, currentLanguage } = useUser();
  const t = useCallback((value) => translateText(value, currentLanguage), [currentLanguage]);
  const [addresses, setAddresses] = useState([]);
  const [selectedAddress, setSelectedAddress] = useState(null);
  const addressIssue = getAddressIssue(selectedAddress);
  const [selectedPayment, setSelectedPayment] = useState("cod");
  const [showAddressModal, setShowAddressModal] = useState(false);
  const [editingAddress, setEditingAddress] = useState(null);
  const [addressBusy, setAddressBusy] = useState(false);
  const [addressLoadError, setAddressLoadError] = useState("");
  const [addressNotice, setAddressNotice] = useState("");
  const [chooseAddress, setChooseAddress] = useState(false);
  const addressSectionRef = useRef(null);
  const openAddressChooser = () => {
    if (!addresses.length) {
      setEditingAddress(null);
      setShowAddressModal(true);
      return;
    }
    setChooseAddress(true);
    addressSectionRef.current?.scrollIntoView?.({ block: "center" });
    const selector = addressSectionRef.current?.querySelector("select");
    (selector || addressSectionRef.current)?.focus({ preventScroll: true });
  };
  const [discountAmount] = useState(0);
  const [stockIssues, setStockIssues] = useState([]);
  const [stockCheckedAt, setStockCheckedAt] = useState("");
  const [assignedBranch, setAssignedBranch] = useState("");
  const [branchError, setBranchError] = useState("");
  const [checkingBranch, setCheckingBranch] = useState(false);
  const orderRequestRef = useRef(null);
  const submissionInFlightRef = useRef(false);

  const resolveAddressBranch = useCallback(async (address) => {
    if (!address) return "";
    return resolveConfiguredBranch(address);
  }, []);

  useEffect(() => {
    let active = true;
    setAssignedBranch("");
    setBranchError("");
    setCheckingBranch(Boolean(selectedAddress));
    if (!selectedAddress) return () => { active = false; };
    resolveAddressBranch(selectedAddress)
      .then((branch) => {
        if (!active) return;
        if (!branch) setBranchError(t("This address is outside the current service areas. Choose another delivery address."));
        setAssignedBranch(branch);
        setCheckingBranch(false);
      })
      .catch((error) => {
        if (active) {
          setBranchError(error.message || t("Unable to determine the service branch."));
          setCheckingBranch(false);
        }
      });
    return () => { active = false; };
  }, [selectedAddress, resolveAddressBranch, t]);

  const serviceAreaId = useMemo(() => {
    if (!assignedBranch) return DEFAULT_SERVICE_AREA_ID;
    return assignedBranch.toLowerCase();
  }, [assignedBranch]);

  const totals = useMemo(() => {
    const subtotal = isBuyNow ? buyNowItem.price * buyNowQuantity : getCartTotal();
    return computePurchaseTotals({
      subtotal,
      serviceAreaId,
      discountAmount,
    });
  }, [getCartTotal, isBuyNow, buyNowItem, buyNowQuantity, serviceAreaId, discountAmount]);

  const syncAddresses = useCallback(
    (nextAddresses, currentId = "") => {
      const normalized = (nextAddresses || []).map(normalizeAddress);
      setAddresses(normalized);
      synchronizeAddresses(normalized);
      setSelectedAddress((previous) => findBestSelectedAddress(normalized, currentId || previous?.id || ""));
      return normalized;
    },
    [synchronizeAddresses],
  );

  const loadAddresses = useCallback(async (fresh = false) => {
    try {
      const response = await apiRequest("/users/addresses", { fresh });
      setAddressLoadError("");
      return syncAddresses(response.addresses || []);
    } catch (error) {
      setAddressLoadError(error.message || t("Unable to load delivery addresses. Please try again."));
      return null;
    }
  }, [syncAddresses, t]);

  useEffect(() => {
    loadAddresses();
  }, [loadAddresses]);

  const computeStockIssues = useCallback(
    (productsResponse = {}) => {
      const rawProducts = Array.isArray(productsResponse.products)
        ? productsResponse.products
        : [];
      const byId = new Map(
        rawProducts.map((p) => [
          String(p.id || p._id || ""),
          Number(p.stock || 0),
        ]),
      );
      const bySku = new Map(
        rawProducts
          .map((p) => [String(p.sku || ""), Number(p.stock || 0)])
          .filter(([sku]) => Boolean(sku)),
      );

      const issues = [];
      for (const item of checkoutItems) {
        const idKey = String(item.id || "");
        const skuKey = String(item.model || item.sku || "");
        const available = byId.has(idKey)
          ? byId.get(idKey)
          : bySku.has(skuKey)
            ? bySku.get(skuKey)
            : null;
        if (available === null) {
          // A cart line that is absent from the assigned branch catalogue is
          // unavailable for this delivery address. Never use another branch's
          // inventory as a fallback.
          issues.push({
            id: idKey,
            name: item.name,
            desired: Number(item.quantity || 0),
            available: 0,
            code: "out_of_stock",
          });
          continue;
        }
        const desired = Number(item.quantity || 0);
        const normalizedAvailable = Number.isFinite(available)
          ? Math.max(0, Math.floor(available))
          : 0;
        if (!Number.isSafeInteger(desired) || desired <= 0) {
          issues.push({ id: idKey, name: item.name, desired, available: normalizedAvailable, code: "invalid_quantity" });
          continue;
        }
        if (normalizedAvailable <= 0) {
          issues.push({
            id: idKey,
            name: item.name,
            desired,
            available: 0,
            code: "out_of_stock",
          });
        } else if (desired > normalizedAvailable) {
          issues.push({
            id: idKey,
            name: item.name,
            desired,
            available: normalizedAvailable,
            code: "insufficient_stock",
          });
        }
      }
      return issues;
    },
    [checkoutItems],
  );

  const refreshStock = useCallback(async (branch = assignedBranch, fresh = false) => {
    if (!branch) {
      setStockIssues([]);
      setStockCheckedAt("");
      return { ok: false, issues: [] };
    }
    try {
      const query = `?branch=${encodeURIComponent(branch)}`;
      const response = await apiRequest(`/products/public${query}`, { fresh });
      setStockIssues(computeStockIssues(response));
      setStockCheckedAt(new Date().toISOString());
      return { ok: true, issues: computeStockIssues(response) };
    } catch (_error) {
      return { ok: false, issues: [] };
    }
  }, [assignedBranch, computeStockIssues]);

  useEffect(() => {
    let mounted = true;
    const run = async () => {
      if (!mounted) return;
      await refreshStock();
    };
    run();
    const pollId = window.setInterval(run, 20000);
    const handleVisibility = () => {
      if (document.visibilityState === "visible") run();
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      mounted = false;
      window.clearInterval(pollId);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [refreshStock]);

  const ensureHasAddressBeforeCheckout = useCallback(async () => {
    const latestAddresses = await loadAddresses(true);
    if (!latestAddresses) {
      void alertDialog(t("Unable to load delivery addresses. Please try again."));
      return null;
    }
    if (selectedAddress?.id && !latestAddresses.some((address) => address.id === selectedAddress.id)) {
      void alertDialog(t("That saved address is no longer available. Select another delivery address for this order."));
      return null;
    }
    const latestSelectedAddress = findBestSelectedAddress(latestAddresses, selectedAddress?.id);
    if (latestSelectedAddress) return latestSelectedAddress;
    setEditingAddress(null);
    setShowAddressModal(true);
    return null;
  }, [loadAddresses, selectedAddress?.id, t]);

  const closeAddressModal = useCallback(() => {
    setShowAddressModal(false);
    setEditingAddress(null);
  }, []);

  const handleSaveAddress = useCallback(
    async (payload) => {
      const isEditingAddress = Boolean(editingAddress?.id);
      setAddressBusy(true);
      try {
        if (isEditingAddress) {
          const response = await apiRequest(
            `/users/addresses/${editingAddress.id}`,
            {
              method: "PATCH",
              body: JSON.stringify(payload),
            },
          );
          syncAddresses(response.addresses || [], editingAddress.id);
        } else {
          const response = await apiRequest("/users/addresses", {
            method: "POST",
            body: JSON.stringify(payload),
          });
          const normalized = syncAddresses(response.addresses || []);
          const newest = normalized[normalized.length - 1];
          if (newest)
            setSelectedAddress(findBestSelectedAddress(normalized, newest.id));
          setAddressNotice(t("Delivery address saved and ready for checkout."));
        }
        closeAddressModal();
        void alertDialog({
          title: isEditingAddress ? t("Delivery address updated") : t("Delivery address added"),
          message: isEditingAddress
            ? t("Your delivery address was updated successfully.")
            : t("Your delivery address was added successfully and is ready for checkout."),
          confirmText: t("Done"),
        });
      } catch (error) {
        if (error?.fieldErrors) {
          // Backend validation error with field-level details
          console.error("Address validation errors:", error.fieldErrors);
          // Re-open modal so user can see errors (modal will display them)
        } else {
          alert(error?.message || t("Unable to save address right now."));
        }
      } finally {
        setAddressBusy(false);
      }
    },
    [editingAddress?.id, syncAddresses, closeAddressModal, t],
  );

  const handleDeleteAddress = useCallback(
    async (address) => {
      if (!address?.id) return;
      const confirmed = await confirmDialog({
        title: t("Delete Address?"),
        message: t("This saved address will no longer be available during checkout."),
        confirmText: t("Delete Address"),
        destructive: true,
      });
      if (!confirmed) return;
      setAddressBusy(true);
      try {
        const response = await apiRequest(`/users/addresses/${address.id}`, {
          method: "DELETE",
        });
        syncAddresses(response.addresses || []);
      } catch (error) {
        alert(error?.message || t("Unable to delete address right now."));
      } finally {
        setAddressBusy(false);
      }
    },
    [syncAddresses, t],
  );

  const handleSetDefaultAddress = useCallback(
    async (address) => {
      if (!address?.id) return;
      setAddressBusy(true);
      try {
        const response = await apiRequest(
          `/users/addresses/${address.id}/default`,
          {
            method: "PATCH",
          },
        );
        syncAddresses(response.addresses || [], address.id);
      } catch (error) {
        alert(error?.message || t("Unable to update default address right now."));
      } finally {
        setAddressBusy(false);
      }
    },
    [syncAddresses, t],
  );

  const [isProcessingPayment, setIsProcessingPayment] = useState(false);

  const submitOrder = useCallback(async () => {
    // Do not read the selectedAddress state after refreshing the address list:
    // React state is asynchronous and can still hold the old, empty address.
    const checkoutAddress = await ensureHasAddressBeforeCheckout();
    if (!checkoutAddress) return;
    const issue = getAddressIssue(checkoutAddress);
    if (issue) {
      setEditingAddress(checkoutAddress);
      setShowAddressModal(true);
      return;
    }
    try {
      const confirmedBranch = await resolveAddressBranch(checkoutAddress);
      if (!confirmedBranch) {
        alert(t("This delivery address is outside the current service areas. Choose another address before checkout."));
        return;
      }
      setAssignedBranch(confirmedBranch);
      const latestStock = await refreshStock(confirmedBranch, true);
      if (!latestStock.ok) {
        alert(t("We could not confirm your delivery branch's current stock. Please try again before placing this order."));
        return;
      }
      if (latestStock.ok && latestStock.issues.length > 0) {
        if (latestStock.issues.some((issue) => issue.code === "invalid_quantity")) {
          alert(t("Each cart quantity must be a positive whole number."));
          return;
        }
        if (latestStock.issues.some((issue) => issue.code === "out_of_stock")) {
          alert(t("This branch currently has no stock of this item"));
          return;
        }
        const message = latestStock.issues
          .map(
            (issue) => `${issue.name}: ${t("Please reduce the requested quantity or choose another item.")}`)
          .join("\n");
        alert(`${t("Some items are no longer available.")}\n\n${message}\n\n${t("Please update your cart and try again.")}`);
        return;
      }
    } catch (error) {
      alert(error.message || t("Unable to determine the service branch. Please try again."));
      return;
    }

    setIsProcessingPayment(true);
    const fingerprint = checkoutFingerprint({ cartItems: checkoutItems, address: checkoutAddress, paymentMethod: selectedPayment });
    if (orderRequestRef.current?.fingerprint !== fingerprint) {
      orderRequestRef.current = { fingerprint, key: getCheckoutIdempotencyKey(fingerprint, storageKey, selectedPayment !== "cod") };
    }

    const fromPostReg = consumePostRegistrationCheckoutIntent();
    const order = buildCustomerOrder({
      cartItems: checkoutItems,
      address: checkoutAddress,
      paymentMethod: selectedPayment,
      serviceAreaId,
      totals,
      fromPostRegistrationCheckout: fromPostReg,
    });

    try {
      const response = await apiRequest("/orders", {
        method: "POST",
        timeoutMs: PAYMENT_CONNECTION_TIMEOUT_MS,
        body: JSON.stringify({
          items: order.items,
          addressId: checkoutAddress.id,
          address: checkoutAddress,
          paymentMethod: selectedPayment,
          total: order.total,
          subtotal: totals.subtotal,
          vatAmount: totals.vatAmount,
          shippingFee: totals.deliveryFee,
          discountAmount: totals.discountAmount,
          idempotencyKey: orderRequestRef.current.key,
        }),
      });
      const created = response.order;
      const orderId = created?._id || created?.id;
      if (!orderId) {
        const error = new Error(t("The order response did not include a reference. Check My Orders before trying again."));
        error.code = "ORDER_REFERENCE_MISSING";
        throw error;
      }
      const paymentUrl =
        response.payment?.checkoutUrl ||
        response.payment?.checkout_url ||
        created?.paymentUrl ||
        created?.paymongo?.checkoutUrl ||
        created?.xendit?.checkoutUrl ||
        "";
      orderRequestRef.current = null;
      clearCheckoutIdempotencyKey(storageKey);
      if (!isBuyNow) await clearCart({ persist: true });
      if (selectedPayment !== "cod") {
        if (!paymentUrl) {
          alert(t("The secure payment link is unavailable. Your order was saved, but payment has not started. Check My Orders before placing another order or contact support."));
          setIsProcessingPayment(false);
          navigate(`/order-confirmation/${encodeURIComponent(orderId)}`, { replace: true });
          return;
        }
        try {
          openOnlineCheckout(paymentUrl, orderId);
        } catch (openError) {
          alert(`${openError?.message || t("Unable to open secure payment.")} ${t("Your order was saved, but payment has not started. Check My Orders before placing another order or contact support.")}`);
          setIsProcessingPayment(false);
          navigate(`/order-confirmation/${encodeURIComponent(orderId)}`, { replace: true });
        }
        return;
      }
      setIsProcessingPayment(false);
      navigate(`/order-confirmation/${encodeURIComponent(orderId)}`, { replace: isBuyNow });
    } catch (error) {
      setIsProcessingPayment(false);
      if (error?.data?.code === "ORDER_PAYMENT_RETRY_REQUIRED" && error.data.orderId) {
        orderRequestRef.current = null;
        clearCheckoutIdempotencyKey(storageKey);
        if (!isBuyNow) await clearCart({ persist: true });
        navigate(`/order-confirmation/${encodeURIComponent(error.data.orderId)}?payment=returned`, { replace: true });
        return;
      }
      if (error?.data?.code === "ORDER_CHECKOUT_FAILED") {
        orderRequestRef.current = null;
        clearCheckoutIdempotencyKey(storageKey);
      }
      if (error?.code === "ORDER_REFERENCE_MISSING") {
        alert(error.message);
        return;
      }
      if (error?.code === "PAYMENT_CONNECTION_TIMEOUT" || error?.code === "API_TIMEOUT") {
        alert(t("Connection timed out. Check My Orders before trying again; your order may still be processing."));
        return;
      }
      if (!error?.status) {
        alert(t("Unable to confirm whether the order was saved. Check My Orders before trying again."));
        return;
      }
      alert(
        error?.message ||
          t("Unable to place order right now. Please review your cart and try again."),
      );
    }
  }, [
    refreshStock,
    ensureHasAddressBeforeCheckout,
    resolveAddressBranch,
    checkoutItems,
    selectedPayment,
    serviceAreaId,
    totals,
    clearCart,
    isBuyNow,
    storageKey,
    navigate,
    t,
  ]);

  const handlePlaceOrder = async () => {
    if (submissionInFlightRef.current || isProcessingPayment || !checkoutItems.length) return;
    submissionInFlightRef.current = true;
    try {
      await submitOrder();
    } finally {
      submissionInFlightRef.current = false;
    }
  };

  if (!isBuyNow && cartLoading) {
    return <main className="loading-screen"><LoadingSkeleton label={t("Loading your cart…")} variant="detail" count={2} /></main>;
  }

  if (checkoutItems.length === 0) {
    return (
      <BoutiqueScreen withHeader={false} background="white">
        <BoutiqueHeader
          title={t("Checkout")}
          leftAction="back"
          onLeftAction={() => navigate("/shop")}
          hideCart
        />
        <BoutiqueBox tag="main" flex={1} align="center" justify="center" padding={60}>
          <BoutiqueStack gap={20} align="center">
            <BoutiqueText variant="h2">{t(isBuyNow ? "No item selected for Buy Now." : "Your cart is empty")}</BoutiqueText>
            <BoutiqueButton
              onClick={() => navigate("/shop")}
              size="lg"
              style={{ width: "auto", padding: "12px 40px" }}
            >
              {t("Continue Shopping")}
            </BoutiqueButton>
          </BoutiqueStack>
        </BoutiqueBox>
        <BoutiqueFooter />
      </BoutiqueScreen>
    );
  }

  return (
    <BoutiqueScreen withHeader={false} background={BQ_COLORS.bg}>
      {isProcessingPayment && (
        <BoutiqueBox
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 3000,
            background: "rgba(0,0,0,0.4)",
            backdropFilter: "blur(4px)",
          }}
          align="center"
          justify="center"
        >
          <BoutiqueBox
            padding={40}
            background="white"
            align="center"
            gap={20}
            style={{
              borderRadius: "24px",
              boxShadow: BQ_SHADOWS.float,
              maxWidth: "400px",
            }}
          >
            <Spinner
              className="bq-spin"
              size={48}
              weight="bold"
              color={BQ_COLORS.brand}
            />
            <BoutiqueText variant="h2">
              {selectedPayment === "gcash" || selectedPayment === "credit"
                ? t("Connecting to secure payment...")
                : t("Submitting your order...")}
            </BoutiqueText>
            <BoutiqueText align="center" color={BQ_COLORS.inkMuted}>
              {t("Please wait. Do not click the payment button again while we connect your order to the secure payment page.")}
            </BoutiqueText>
          </BoutiqueBox>
        </BoutiqueBox>
      )}

      <BoutiqueHeader
        title={t("Checkout")}
        leftAction="back"
        onLeftAction={() => navigate("/shop")}
        hideCart
      />

      <BoutiqueBox
        tag="main"
        direction="row"
        flex={1}
        width="100%"
        className="checkout-main"
        style={{ maxWidth: "1400px", margin: "0 auto" }}
      >
        <BoutiqueBox flex={1} padding="32px" className="checkout-left">
          <BoutiqueStack gap={32}>
            {addressNotice ? (
              <div className="checkout-address-notice" role="status">
                <CheckCircle size={20} weight="fill" aria-hidden="true" />
                <span>{addressNotice}</span>
                <button type="button" onClick={() => setAddressNotice("")} aria-label={t("Dismiss address alert")}>×</button>
              </div>
            ) : null}
            {addressLoadError && <div role="alert">{addressLoadError} <button type="button" onClick={() => loadAddresses(true)}>{t("Try again")}</button></div>}
            <DeliveryAddress
              addresses={addresses}
              selectedAddress={selectedAddress}
              addressIssue={addressIssue}
              onSelectAddress={(address) => { setSelectedAddress(address); setChooseAddress(false); }}
              sectionRef={addressSectionRef}
              chooseAddress={chooseAddress}
              onAddAddress={() => {
                setEditingAddress(null);
                setShowAddressModal(true);
              }}
              onEditAddress={(address) => {
                setEditingAddress(address);
                setShowAddressModal(true);
              }}
              onDeleteAddress={handleDeleteAddress}
              onSetDefaultAddress={handleSetDefaultAddress}
              isBusy={addressBusy}
            />

            {assignedBranch && (
              <BoutiqueBox
                padding={24}
                background={BQ_COLORS.bgAlt}
                style={{
                  borderRadius: "20px",
                  border: `1.5px dashed ${BQ_COLORS.border}`,
                }}
              >
                <BoutiqueBox
                  direction="row"
                  align="center"
                  gap={10}
                  margin="0 0 16px"
                >
                  <Buildings size={20} weight="fill" color={BQ_COLORS.accent} />
                  <BoutiqueText variant="label">{t("Your delivery branch")}</BoutiqueText>
                </BoutiqueBox>
                <BoutiqueStack gap={4}>
                  <BoutiqueText variant="h3">
                    {assignedBranch} {t("Branch")}
                  </BoutiqueText>
                  <BoutiqueText size="13px" color={BQ_COLORS.inkMuted}>
                    {t("Chosen for your delivery address in")}{" "}
                    <strong>{[selectedAddress?.city, selectedAddress?.province].filter(Boolean).join(", ")}</strong>.
                  </BoutiqueText>
                </BoutiqueStack>
              </BoutiqueBox>
            )}
            {branchError ? <BoutiqueText size="13px" color={BQ_COLORS.danger}>{branchError}</BoutiqueText> : null}

            <PaymentMethod
              selectedMethod={selectedPayment}
              onSelectMethod={setSelectedPayment}
              branchHint={
                assignedBranch
                  ? (isFilipino(currentLanguage) ? `Ipapadala ang order mula sa sangay ng ${assignedBranch} batay sa napiling address ng paghahatid.` : `This order will be routed from the ${assignedBranch} branch based on the selected delivery address.`)
                  : t("The branch assignment will be determined once you choose a delivery address.")
              }
            />
          </BoutiqueStack>
        </BoutiqueBox>

        <BoutiqueBox
          width={440}
          padding="32px"
          className="checkout-right"
          style={{ position: "sticky", top: "80px", height: "fit-content" }}
        >
          <OrderSummary
            cart={checkoutItems}
            selectedPayment={selectedPayment}
            totals={totals}
            onPlaceOrder={handlePlaceOrder}
            onUpdateQuantity={isBuyNow ? (_id, quantity) => {
              if (!submissionInFlightRef.current && Number.isSafeInteger(quantity) && quantity > 0) setBuyNowQuantity(quantity);
            } : updateQuantity}
            onRemoveItem={isBuyNow ? () => { if (!submissionInFlightRef.current) setBuyNowQuantity(0); } : removeFromCart}
            stockIssues={stockIssues}
            stockCheckedAt={stockCheckedAt}
            isProcessing={isProcessingPayment}
            deliveryUnavailable={!selectedAddress || Boolean(addressIssue || branchError) || !assignedBranch}
            deliveryActionLabel={addressIssue ? "Edit Address" : undefined}
            checkingDelivery={checkingBranch && !addressIssue}
            onChooseAddress={addressIssue ? () => {
              setEditingAddress(selectedAddress);
              setShowAddressModal(true);
            } : openAddressChooser}
          />
        </BoutiqueBox>
      </BoutiqueBox>

      {showAddressModal && (
        <AddAddressModal
          onClose={closeAddressModal}
          onSave={handleSaveAddress}
          initialAddress={editingAddress}
          title={editingAddress ? t("Edit Address") : t("Add New Address")}
          saveLabel={editingAddress ? t("Save Changes") : t("Save Address")}
          isSaving={addressBusy}
        />
      )}

      <BoutiqueFooter />

      <style
        dangerouslySetInnerHTML={{
          __html: `
        .bq-spin { animation: bq-spin 1s linear infinite; }
        @keyframes bq-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }

        @media (max-width: 1024px) {
          .checkout-main { flex-direction: column !important; }
          .checkout-right { width: 100% !important; position: static !important; }
        }
      `,
        }}
      />
    </BoutiqueScreen>
  );
}

export default Checkout;
