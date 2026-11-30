const decode = (value = "") => {
  try { return decodeURIComponent(value); } catch { return ""; }
};

export const resolveCustomerNotificationRoute = (notification = {}) => {
  const route = typeof notification.route === "string" ? notification.route : "";
  const [path, query] = route.split("?");
  const params = new URLSearchParams(query);
  const unitPathId = decode(path.match(/^\/customer\/units\/([^/]+)$/)?.[1]);
  const targetType = String(notification.targetType || "").toLowerCase();
  const category = String(notification.category || "").toLowerCase();
  const type = String(notification.type || "").toLowerCase();
  const title = String(notification.title || "").toLowerCase();
  const targetUrl = (page, param) => {
    const id = notification.targetId || params.get(param);
    return id ? page + "?" + param + "=" + encodeURIComponent(id) : page;
  };

  if (targetType === "order" || ["order", "payment", "delivery"].includes(type) || ["/customer/orders", "/my-orders"].includes(path)) {
    return targetUrl("/my-orders", "orderId");
  }
  if (["contact", "contact_message"].includes(targetType) || ["/customer/contact", "/contact"].includes(path)) {
    return targetUrl("/contact", "messageId");
  }
  if (["service_request", "service"].includes(targetType) || ["/customer/service-requests", "/customer/services", "/services"].includes(path)) {
    return targetUrl("/services", "requestId");
  }
  const isUnit = ["unit", "warranty"].includes(targetType) || ["maintenance_due", "amp_due_soon", "amp_overdue"].includes(category);
  if (isUnit || type === "warranty" || unitPathId || ["/myunit", "/customer/units"].includes(path)) {
    const unitId = unitPathId || params.get("unitId") || (isUnit ? notification.targetId : "");
    const page = type === "warranty" || targetType === "warranty" || params.get("page") === "warranty" ? "warranty" : "amp";
    return unitId ? "/myunit?unitId=" + encodeURIComponent(unitId) + "&page=" + page : "/myunit";
  }
  if (type === "service") return "/services";
  if (["track your order status", "track live activity"].includes(title)) return "/my-orders";
  if (["welcome to aeropulse", "welcome back to aeropulse"].includes(title)) return "/shop";
  if (["/settings", "/customer/settings"].includes(path)) return "/settings" + (query ? "?" + query : "");
  if (["/customer/home", "/customer/shop"].includes(path)) return "/shop";
  if (["/home", "/shop", "/profile", "/faq"].includes(path)) return route;
  return "";
};
