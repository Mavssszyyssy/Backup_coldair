import { readMobileDisplay } from "./displayCache";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { apiFetch } from "../constants/config";
import {
  getStoredToken,
  retryPaymongoCheckout as retryPaymongoCheckoutRequest,
  verifyPaymongoCheckout as verifyPaymongoCheckoutRequest,
} from "./api";
import { resolveOrderDeliveryStatus } from "./orderStatusService";

const STORAGE_KEY = "orders_storage_v1";

export const ORDER_STATUS = {
  PENDING: "PENDING",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
  RELEASED: "RELEASED",
  CANCELLED: "CANCELLED",
};

export const ORDER_DELIVERY_STATUS = {
  NOT_STARTED: "NOT_STARTED",
  PREPARING: "PREPARING",
  OUT_FOR_DELIVERY: "OUT_FOR_DELIVERY",
  DELIVERED: "DELIVERED",
  FAILED_ATTEMPT: "FAILED_ATTEMPT",
};

export const ORDER_PAYMENT_STATUS = {
  COD_PENDING: "COD_PENDING",
  PENDING_VERIFICATION: "PENDING_VERIFICATION",
  VERIFIED: "VERIFIED",
  FAILED: "FAILED",
  NOT_REQUIRED: "NOT_REQUIRED",
};

function safeParse(value, fallback) {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function normalizeOrderItem(item = {}) {
  const serialUnits = Array.isArray(item.serialUnits)
    ? item.serialUnits
        .map((unit) => ({
          serialNumber: String(unit?.serialNumber || "").trim(),
          qrCode: String(unit?.qrCode || "").trim(),
          branch: String(unit?.branch || item.sourceBranch || "").trim(),
          status: String(unit?.status || "").trim(),
          productSku: String(unit?.productSku || item.sku || "").trim(),
          productName: String(unit?.productName || item.name || "").trim(),
        }))
        .filter((unit) => unit.serialNumber || unit.qrCode)
    : [];
  const serialNumbers = Array.from(
    new Set(
      [
        ...(Array.isArray(item.serialNumbers) ? item.serialNumbers : []),
        ...serialUnits.map((unit) => unit.serialNumber),
      ]
        .map((serial) => String(serial || "").trim())
        .filter(Boolean),
    ),
  );

  return {
    id: item.id || `order_item_${Date.now()}_${Math.floor(Math.random() * 100000)}`,
    productId: item.productId || item.product_id || item.id || "",
    name: item.name || item.productName || "AC Product",
    model: item.model || item.sku || item.productSku || serialUnits[0]?.productSku || "",
    quantity: Number(item.quantity || 1),
    price: Number(item.price || 0),
    specs: item.specs || "",
    horsepower: Number(item.horsepower || 0),
    sourceBranch: item.sourceBranch || "",
    serialNumbers,
    serialUnits,
  };
}

function paymentStatusFromOrder(order = {}) {
  if (order.paymentStatus) return order.paymentStatus;
  if (order.status === "paid") return ORDER_PAYMENT_STATUS.VERIFIED;
  if (order.paymentMethod === "cod") return ORDER_PAYMENT_STATUS.COD_PENDING;
  return ORDER_PAYMENT_STATUS.PENDING_VERIFICATION;
}

function statusFromWorkflow(order = {}) {
  if (order.workflowStatus === "cancelled" || order.status === "cancelled") return ORDER_STATUS.CANCELLED;
  if (order.workflowStatus === "complete") return ORDER_STATUS.RELEASED;
  if (order.workflowStatus === "to_install") return ORDER_STATUS.RELEASED;
  if (["to_deliver", "to_dispatch", "for_rescheduling"].includes(order.workflowStatus) || order.status === "paid") return ORDER_STATUS.APPROVED;
  return order.status || ORDER_STATUS.PENDING;
}

export function normalizeOrder(order = {}) {
  const createdAt = order.createdAt || new Date().toISOString();
  const items = Array.isArray(order.items)
    ? order.items.map(normalizeOrderItem)
    : [];
  const subtotal = items.reduce(
    (sum, item) => sum + Number(item.quantity || 0) * Number(item.price || 0),
    0,
  );

  return {
    id: order.id || order._id || order.orderCode || `order_${Date.now()}_${Math.floor(Math.random() * 100000)}`,
    orderCode: order.orderCode || order.code || "",
    userId: order.userId || order.customer || "",
    customerEmail: order.customerEmail || "",
    customerName: order.customerName || "",
    trackingNumber: order.trackingNumber || "",
    items,
    address: order.address || null,
    paymentMethod: order.paymentMethod || "COD",
    paymentProvider: order.paymentProvider || "",
    paymentCheckoutState: order.paymentCheckoutState || "",
    paymongo: order.paymongo || null,
    xendit: order.xendit || null,
    paymentRetryCount: Number(order.paymentRetryCount ?? order.paymongo?.retryAttempts ?? order.xendit?.retryAttempts ?? 0),
    paymentUrl: order.paymentUrl || order.paymongo?.checkoutUrl || order.xendit?.checkoutUrl || "",
    status: statusFromWorkflow(order),
    workflowStatus: order.workflowStatus || "",
    workflowLabel: order.workflowLabel || "",
    estimatedDelivery: order.estimatedDelivery || "",
    estimatedArrival: order.estimatedArrival || "",
    installationDate: order.installationDate || "",
    installationTimeSlot: order.installationTimeSlot || "",
    assignedTechnician: order.assignedTechnician || "",
    receipt: order.receipt || null,
    codCollection: order.codCollection || null,
    invoice: order.invoice || null,
    receiptAvailable: Boolean(order.receiptAvailable),
    tracking: order.tracking || { timeline: [], currentLabel: order.workflowLabel || "Order Placed" },
    refundReview: order.refundReview || null,
    cancellationRequest: order.cancellationRequest || null,
    customerBranch: order.customerBranch || "",
    stockSourceBranch: order.stockSourceBranch || "",
    cancelledAt: order.cancelledAt || null,
    cancellationReason: order.cancellationReason || "",
    deliveryStatus:
      resolveOrderDeliveryStatus(order.workflowStatus, order.deliveryStatus),
    paymentStatus:
      paymentStatusFromOrder(order),
    serviceRequestId: order.serviceRequestId || "",
    subtotal: Number(order.subtotal || order.subtotalAmount || order.receipt?.subtotalAmount || subtotal),
    vatAmount: Number(order.vatAmount || order.receipt?.vatAmount || 0),
    shippingFee: Number(order.shippingFee || order.deliveryFee || order.receipt?.shippingFee || 0),
    discountAmount: Number(order.discountAmount || 0),
    total: Number(order.total || order.totalAmount || order.receipt?.amountPaid || subtotal),
    createdAt,
    updatedAt: order.updatedAt || createdAt,
  };
}

async function fetchBackendOrders({ display = false } = {}) {
  const token = await getStoredToken();
  if (!token) return [];
  if (display) return readMobileDisplay("/orders/me?limit=100", token, () => fetchBackendOrders());
  const response = await apiFetch("/orders/me?limit=100", {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error("Unable to fetch backend orders.");
  const data = await response.json().catch(() => ({}));
  return Array.isArray(data?.orders) ? data.orders.map(normalizeOrder) : [];
}

export async function getAllOrders({ sync = true, display = false } = {}) {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  const parsed = safeParse(raw, []);
  const localOrders = Array.isArray(parsed) ? parsed.map(normalizeOrder) : [];

  if (!sync) return localOrders;

  try {
    const backendOrders = await fetchBackendOrders({ display });
    // The backend is the transaction source of truth. Merging device-only
    // entries here made old orders appear on the wrong device or remain after
    // a server-side cancellation. Cache the latest server result instead.
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(backendOrders));
    return backendOrders;
  } catch {
    return localOrders;
  }
}

export async function saveAllOrders(orders = []) {
  const normalized = orders.map(normalizeOrder);
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  return normalized;
}

export async function getOrderById(orderId) {
  const orders = await getAllOrders({ sync: false });
  const cachedOrder = orders.find(
      (item) =>
        String(item.id) === String(orderId) ||
        String(item.orderCode || "") === String(orderId),
    ) || null;

  try {
    const token = await getStoredToken();
    if (!token) return cachedOrder;
    const response = await apiFetch(
      `/orders/me/${encodeURIComponent(orderId)}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    if (!response.ok) throw new Error("Unable to fetch this order.");
    const data = await response.json().catch(() => ({}));
    if (!data?.order) return cachedOrder;
    const normalized = normalizeOrder(data.order);
    await saveAllOrders([
      normalized,
      ...orders.filter((item) => String(item.id) !== String(normalized.id)),
    ]);
    return normalized;
  } catch {
    return cachedOrder;
  }
}

export async function getOrderPage(page = 1, limit = 10, filters = {}, options = {}) {
  const token = await getStoredToken();
  if (!token) throw new Error("Please sign in again to view your orders.");
  const safePage = Math.max(1, Math.floor(Number(page) || 1));
  const safeLimit = Math.min(25, Math.max(1, Math.floor(Number(limit) || 10)));
  const query = new URLSearchParams({ page: String(safePage), limit: String(safeLimit), sort: "updated" });
  for (const key of ["search", "orderStatus", "paymentStatus", "dateRange"]) {
    if (filters[key]) query.set(key, String(filters[key]));
  }
  if (options.display) return readMobileDisplay(`/orders/me?${query.toString()}`, token, () => getOrderPage(page, limit, filters), options);
  const response = await apiFetch(`/orders/me?${query.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error("Unable to load orders. Please try again.");
  const data = await response.json();
  return {
    orders: Array.isArray(data.orders) ? data.orders.map(normalizeOrder) : [],
    pagination: data.pagination || { page: safePage, limit: safeLimit, total: 0, totalPages: 1 },
  };
}

export async function getOrdersByUser(user = {}, { sync = true, display = false } = {}) {
  const orders = await getAllOrders({ sync, display });
  return orders
    .filter((order) => {
      if (user?.id && String(order.userId) === String(user.id)) return true;
      if (user?.email) {
        return (
          String(order.customerEmail || "").toLowerCase() ===
          String(user.email).toLowerCase()
        );
      }
      return false;
    })
    .sort(
      (a, b) =>
        new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt),
    );
}

export async function verifyOrderPayment(orderId) {
  const token = await getStoredToken();
  if (!token) throw new Error("Please sign in again before verifying payment.");
  const response = await verifyPaymongoCheckoutRequest(token, orderId);
  if (response?.order) {
    const normalized = normalizeOrder(response.order);
    const orders = await getAllOrders({ sync: false });
    await saveAllOrders([
      normalized,
      ...orders.filter((item) => String(item.id) !== String(normalized.id)),
    ]);
    return normalized;
  }
  return null;
}

export async function retryOrderPayment(orderId) {
  const token = await getStoredToken();
  if (!token) throw new Error("Please sign in again before paying.");
  const response = await retryPaymongoCheckoutRequest(token, orderId);
  return (
    response?.payment?.checkoutUrl ||
    response?.order?.paymentUrl ||
    response?.order?.paymongo?.checkoutUrl ||
    response?.order?.xendit?.checkoutUrl ||
    ""
  );
}

export async function requestOrderCancellation(orderId, reason = "") {
  const token = await getStoredToken();
  if (!token) throw new Error("Please sign in again before cancelling this order.");
  const response = await apiFetch(`/orders/me/${encodeURIComponent(orderId)}/cancel-request`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ reason }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.message || data?.error || "Unable to request cancellation.");
  }
  const normalized = data.order ? normalizeOrder(data.order) : null;
  if (normalized) {
    const orders = await getAllOrders({ sync: false });
    await saveAllOrders([normalized, ...orders.filter((item) => String(item.id) !== String(normalized.id))]);
  }
  return {
    order: normalized,
    message: data.message || "Cancellation request submitted.",
  };
}
