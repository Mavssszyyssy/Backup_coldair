import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import Checkout from "./Checkout";
import { apiRequest } from "../../config/api";
import { openOnlineCheckout } from "../../domain/checkout/openOnlineCheckout";

const fixture = vi.hoisted(() => ({
  cart: [{ id: "p1", name: "AC", price: 100, quantity: 1 }],
  clearCart: vi.fn(),
  updateQuantity: vi.fn(),
  removeFromCart: vi.fn(),
  getCartTotal: () => 100,
  synchronizeAddresses: vi.fn(),
}));

vi.mock("../../config/api", () => ({ apiRequest: vi.fn() }));
vi.mock("../../domain/checkout/openOnlineCheckout", () => ({ openOnlineCheckout: vi.fn() }));
vi.mock("../../context/CartContext", () => ({ useCart: () => fixture }));
vi.mock("../../context/UserContext", () => ({ useUser: () => fixture }));
vi.mock("../../domain/branches/branchRouting", () => ({ resolveConfiguredBranch: async () => "Cavite" }));
vi.mock("../common/boutique/BoutiqueHeader", () => ({ default: () => null }));
vi.mock("../common/boutique/BoutiqueFooter", () => ({ default: () => null }));

const address = {
  id: "a1", label: "Home", name: "Test Customer", street: "Test street",
  city: "Bacoor", barangay: "Molino I", province: "Cavite", region: "CALABARZON",
  postalCode: "4102", phone: "+63 912-345-6789", isDefault: true,
};

const renderCheckout = async (payment, orderError = null, buyNowItem = null) => {
  apiRequest.mockImplementation(async (path) => {
    if (path === "/users/addresses") return { addresses: [address] };
    if (path.startsWith("/products/public")) return { products: [{ id: "p1", stock: 5 }, { id: "p2", stock: 5 }] };
    if (path === "/orders") {
      if (orderError) throw orderError;
      return { order: { id: "order123" }, payment };
    }
    throw new Error(`Unexpected request: ${path}`);
  });
  render(
    <MemoryRouter initialEntries={[{ pathname: "/checkout", state: buyNowItem ? { buyNowItem } : null }]}>
      <Routes>
        <Route path="/checkout" element={<Checkout />} />
        <Route path="/order-confirmation/:id" element={<div>Saved order confirmation</div>} />
      </Routes>
    </MemoryRouter>,
  );
  await screen.findByText("Test street");
  if (buyNowItem) {
    expect(screen.getByText(buyNowItem.name)).toBeInTheDocument();
    expect(screen.queryByText("AC")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: `Increase quantity of ${buyNowItem.name}` }));
  }
  fireEvent.click(screen.getByText("GCash"));
  await waitFor(() => expect(screen.getByRole("button", { name: "Place order" })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "Place order" }));
  await waitFor(() => expect(apiRequest).toHaveBeenCalledWith("/orders", expect.objectContaining({ method: "POST" })));
  const [, orderRequest] = apiRequest.mock.calls.find(([path]) => path === "/orders");
  expect(JSON.parse(orderRequest.body)).toMatchObject({ addressId: "a1", address: { phone: "09123456789" } });
};

beforeEach(() => {
  vi.clearAllMocks();
  openOnlineCheckout.mockReset();
  sessionStorage.clear();
  vi.spyOn(window, "alert").mockImplementation(() => {});
});

afterEach(() => vi.restoreAllMocks());

it("shows a missing-link error and opens the saved order without launching payment", async () => {
  await renderCheckout(null);
  await screen.findByText("Saved order confirmation");
  expect(window.alert).toHaveBeenCalledWith(expect.stringMatching(/payment link is unavailable.*order was saved.*payment has not started/i));
  expect(openOnlineCheckout).not.toHaveBeenCalled();
  expect(fixture.clearCart).toHaveBeenCalledTimes(1);
});

it("shows the gateway error and keeps the cart when PayMongo cannot create a link", async () => {
  const gatewayError = Object.assign(
    new Error("Unable to start PayMongo checkout: PayMongo did not return a checkout URL."),
    { status: 502 },
  );
  await renderCheckout(null, gatewayError);
  await waitFor(() => expect(window.alert).toHaveBeenCalledWith(gatewayError.message));
  expect(openOnlineCheckout).not.toHaveBeenCalled();
  expect(fixture.clearCart).not.toHaveBeenCalled();
});

it("shows an open failure without claiming the saved order was never created", async () => {
  openOnlineCheckout.mockImplementation(() => { throw new Error("This browser could not open the secure payment link."); });
  await renderCheckout({ checkoutUrl: "https://checkout.paymongo.com/test" });
  await screen.findByText("Saved order confirmation");
  expect(openOnlineCheckout).toHaveBeenCalledWith("https://checkout.paymongo.com/test", "order123");
  expect(window.alert).toHaveBeenCalledWith(expect.stringMatching(/could not open.*order was saved.*payment has not started/i));
  expect(window.alert).not.toHaveBeenCalledWith(expect.stringMatching(/no order or stock change was made/i));
  expect(fixture.clearCart).toHaveBeenCalledTimes(1);
});

it("continues to open a valid PayMongo test checkout link", async () => {
  await renderCheckout({ checkoutUrl: "https://checkout.paymongo.com/test" });
  await waitFor(() => expect(openOnlineCheckout).toHaveBeenCalledWith("https://checkout.paymongo.com/test", "order123"));
  expect(window.alert).not.toHaveBeenCalled();
  expect(fixture.clearCart).toHaveBeenCalledTimes(1);
});

it("opens the same saved order instead of reopening PayMongo when checkout replays a previous submission", async () => {
  await renderCheckout(null, Object.assign(new Error("This order already exists."), {
    status: 409, data: { code: "ORDER_PAYMENT_RETRY_REQUIRED", orderId: "order123" },
  }));
  await screen.findByText("Saved order confirmation");
  expect(openOnlineCheckout).not.toHaveBeenCalled();
  expect(window.alert).not.toHaveBeenCalled();
  expect(fixture.clearCart).toHaveBeenCalledTimes(1);
});

it("Buy Now submits only its selected product and quantity and leaves the cart alone", async () => {
  await renderCheckout(null, null, { id: "p2", name: "Direct purchase AC", price: 200, quantity: 2, stock: 5 });
  await screen.findByText("Saved order confirmation");
  const [, request] = apiRequest.mock.calls.find(([path]) => path === "/orders");
  expect(JSON.parse(request.body)).toMatchObject({ items: [{ id: "p2", quantity: 3 }], subtotal: 600 });
  expect(JSON.parse(request.body).items).toHaveLength(1);
  expect(fixture.clearCart).not.toHaveBeenCalled();
  expect(fixture.updateQuantity).not.toHaveBeenCalled();
  expect(fixture.removeFromCart).not.toHaveBeenCalled();
});
