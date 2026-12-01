import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Alert, Linking } from "react-native";
import CheckoutScreen from "../app/customer/checkout";

const mockProduct = { id: "p1", name: "AC", sku: "test-sku", price: 100, stock: 5, inStock: true, quantity: 1 };
const mockCart = { cart: [mockProduct], clearCart: jest.fn(), replaceCart: jest.fn() };
const mockUser = { id: "customer-1", phone: "+63 912-345-6789", addresses: [{
  id: "home", isDefault: true, name: "Test Customer", street: "Test Street", barangay: "Molino I",
  city: "Bacoor", province: "Cavite", region: "CALABARZON", phone: "", postalCode: "4102",
}] };
const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockMe = jest.fn();
const mockCreateOrder = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ replace: mockReplace, push: mockPush }),
  useLocalSearchParams: () => ({}),
  usePathname: () => "/customer/checkout",
}));
jest.mock("@react-native-async-storage/async-storage", () => require("@react-native-async-storage/async-storage/jest/async-storage-mock"));
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);
jest.mock("../context/CartContext", () => ({ useCart: () => mockCart }));
jest.mock("../context/UserContext", () => ({ useUserContext: () => ({ current: mockUser, token: "test-token" }) }));
jest.mock("../hooks/useInterfaceLanguage", () => ({ useInterfaceLanguage: () => ({ t: (value) => value }) }));
jest.mock("./api", () => ({ createOrder: (...args) => mockCreateOrder(...args), me: (...args) => mockMe(...args) }));
jest.mock("./ecommerceService", () => ({
  fetchShopProducts: async () => [mockProduct],
  resolveConfiguredInventoryBranch: async () => "Cavite",
  formatPeso: (amount) => `PHP ${amount}`,
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockUser.phone = "+63 912-345-6789";
  mockMe.mockResolvedValue({
    success: true,
    user: {
      ...mockUser,
      addresses: [
        { ...mockUser.addresses[0], isDefault: false },
        { ...mockUser.addresses[0], id: "changed-default", phone: "09182345678", isDefault: true },
      ],
    },
  });
});
afterEach(() => jest.restoreAllMocks());

async function submitCheckout() {
  await render(<CheckoutScreen />);
  await waitFor(() => expect(screen.getByRole("button", { name: "Continue to payment" })).toBeEnabled());
  expect(screen.getByText("Delivery mobile number · 09123456789")).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Continue to payment" }));
  await waitFor(() => expect(mockCreateOrder).toHaveBeenCalledWith("test-token", expect.objectContaining({
    addressId: "home", address: expect.objectContaining({ phone: "09123456789" }),
  })));
}

test("switches to the saved order before opening PayMongo in the browser", async () => {
  const url = "https://checkout.example/test";
  mockCreateOrder.mockResolvedValue({ success: true, order: { id: "order-1" }, payment: { checkoutUrl: url } });
  jest.spyOn(Linking, "canOpenURL").mockResolvedValue(true);
  const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  await submitCheckout();
  await waitFor(() => expect(open).toHaveBeenCalledWith(url));
  expect(mockReplace).toHaveBeenCalledWith("/customer/order-confirmation/order-1?payment=returned");
  expect(mockReplace.mock.invocationCallOrder[0]).toBeLessThan(open.mock.invocationCallOrder[0]);
  expect(mockCart.clearCart).toHaveBeenCalledTimes(1);
  expect(mockCreateOrder).toHaveBeenCalledTimes(1);
  expect(mockMe).toHaveBeenCalledWith("test-token", { fresh: true });
});

test("a missing delivery phone opens the selected address for editing and blocks payment", async () => {
  mockUser.phone = "";
  await render(<CheckoutScreen />);
  expect(screen.getByText(/Address needs review.*Phone number is required/)).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Edit delivery address" }));
  expect(mockPush).toHaveBeenCalledWith({ pathname: "/customer/settings", params: { editAddress: "home" } });
  expect(mockCreateOrder).not.toHaveBeenCalled();
});

test("an unavailable payment link still leaves the user on the existing order", async () => {
  mockCreateOrder.mockResolvedValue({ success: true, order: { id: "order-1" } });
  const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  await submitCheckout();
  await waitFor(() => expect(alert).toHaveBeenCalledWith("Payment connection failed", expect.stringContaining("Your order was saved")));
  expect(mockReplace).toHaveBeenCalledWith("/customer/order-confirmation/order-1?payment=returned");
  expect(open).not.toHaveBeenCalled();
});
