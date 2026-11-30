import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { apiRequest } from "../../config/api";
import MyOrders from "./MyOrders";

vi.mock("../../config/api", () => ({ apiRequest: vi.fn() }));
vi.mock("../../context/UserContext", () => ({ useUser: () => ({ isAuthenticated: true, currentLanguage: "English" }) }));
const addToCart = vi.hoisted(() => vi.fn());
vi.mock("../../context/CartContext", () => ({ useCart: () => ({ cart: [], addToCart }) }));
vi.mock("../../domain/branches/branchRouting", () => ({ resolveConfiguredBranch: async () => "Cavite" }));
vi.mock("../common/boutique/BoutiqueHeader", () => ({ default: () => null }));

test("the loading skeleton appears before the backend confirms that order history is empty", async () => {
  let finish;
  apiRequest.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
  render(<MemoryRouter><MyOrders /></MemoryRouter>);

  expect(screen.getByText("Loading orders...")).toBeInTheDocument();
  expect(screen.queryByText("No Orders Yet")).not.toBeInTheDocument();
  await act(() => finish({ orders: [] }));
  expect(screen.getByText("No Orders Yet")).toBeInTheDocument();
  expect(screen.queryByText("Loading orders...")).not.toBeInTheDocument();
});

test("an empty filtered result does not tell the customer they have never ordered", async () => {
  apiRequest.mockResolvedValue({ orders: [] });
  render(<MemoryRouter initialEntries={["/my-orders?status=to_deliver"]}><MyOrders /></MemoryRouter>);

  expect(await screen.findByText("No matching orders")).toBeInTheDocument();
  expect(screen.queryByText("No Orders Yet")).not.toBeInTheDocument();
  expect(apiRequest).toHaveBeenCalledWith(expect.stringContaining("orderStatus=to_deliver"), expect.objectContaining({ onCached: expect.any(Function) }));
});

test("revisiting order history shows the saved result while the server refreshes it", async () => {
  let finish;
  apiRequest.mockImplementation((_path, { onCached }) => {
    onCached({ orders: [] }, 50_000);
    return new Promise((resolve) => { finish = resolve; });
  });
  render(<MemoryRouter><MyOrders /></MemoryRouter>);

  expect(screen.getByText("No Orders Yet")).toBeInTheDocument();
  expect(screen.queryByText("Loading orders...")).not.toBeInTheDocument();
  await act(() => finish({ orders: [{ id: "order-1", orderCode: "ORD-REFRESHED", items: [] }] }));
  expect(screen.queryByText("No Orders Yet")).not.toBeInTheDocument();
});

test("reorder adds current branch inventory and opens the cart from a clean shop route", async () => {
  apiRequest.mockImplementation(async (path) => {
    if (path === "/users/addresses") return { addresses: [{ city: "Bacoor", isDefault: true }] };
    if (path === "/products/public?branch=Cavite") return { products: [{ id: "ac-1", name: "Current AC", price: 24000, stock: 2 }] };
    return { orders: [{ id: "order-1", items: [{ productId: "ac-1", name: "Old AC", quantity: 1, price: 20000 }] }] };
  });
  function ShopDestination() {
    const location = useLocation();
    return <p>{location.state?.openCart ? "Cart open" : "Cart closed"}{location.search}</p>;
  }
  render(<MemoryRouter initialEntries={["/my-orders"]}><Routes>
    <Route path="/my-orders" element={<MyOrders />} />
    <Route path="/shop" element={<ShopDestination />} />
  </Routes></MemoryRouter>);
  fireEvent.click(await screen.findByRole("button", { name: "Reorder" }));
  expect(await screen.findByText("Cart open")).toBeInTheDocument();
  expect(addToCart).toHaveBeenCalledWith(expect.objectContaining({ id: "ac-1", price: 24000, fulfillmentBranch: "Cavite" }), 1);
});
