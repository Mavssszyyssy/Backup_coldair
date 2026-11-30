export function resolveNotificationRoute(item = {}, role = "") {
  const text = `${item.title || ""} ${item.message || ""}`.toLowerCase();
  const normalizedRole = String(role || item.role || "").toLowerCase();
  const route = typeof item.route === "string" ? item.route : "";

  if (normalizedRole === "technician") {
    if (route.startsWith("/technician/task/")) return route;
    if (item.targetType === "task" && item.targetId) {
      return `/technician/task/${encodeURIComponent(item.targetId)}/information`;
    }
    if (route === "/technician/tasks") return "/technician/tasks?schedule=all";
    if (route.startsWith("/technician/")) return route;
    if (route === "/tech/tasks" || route.startsWith("/tech/tasks/")) return "/technician/tasks";
    if (route === "/tech/dashboard") return "/technician/dashboard";
    return item.targetType === "task" || /task|work order|warranty|service|part/.test(text) ? "/technician/tasks?schedule=all" : "/technician/dashboard";
  }

  const [path, query] = route.split("?");
  const params = new URLSearchParams(query);
  const targetType = String(item.targetType || "").toLowerCase();
  const type = String(item.type || "").toLowerCase();
  const title = String(item.title || "").toLowerCase();
  const targetUrl = (screen, param) => {
    const id = item.targetId || params.get(param);
    return id ? screen + "?" + param + "=" + encodeURIComponent(id) : screen;
  };

  if (targetType === "order" || ["order", "payment", "delivery"].includes(type) || ["/my-orders", "/customer/orders"].includes(path)) {
    return targetUrl("/customer/orders", "orderId");
  }
  if (["contact", "contact_message"].includes(targetType) || ["/contact", "/customer/contact"].includes(path)) {
    return targetUrl("/customer/contact", "messageId");
  }
  if (["service_request", "service"].includes(targetType) || ["/services", "/customer/services", "/customer/service-requests"].includes(path)) {
    return targetUrl("/customer/services", "requestId");
  }
  const unitPath = path.match(/^\/customer\/units\/([^/]+)$/);
  const isUnit = ["unit", "warranty"].includes(targetType) || ["maintenance_due", "amp_due_soon", "amp_overdue"].includes(item.category);
  if (isUnit || type === "warranty" || unitPath || ["/myunit", "/customer/units"].includes(path)) {
    const unitId = unitPath?.[1] || encodeURIComponent(params.get("unitId") || (isUnit ? item.targetId || "" : ""));
    const page = type === "warranty" || targetType === "warranty" || params.get("page") === "warranty" ? "warranty" : "amp";
    return unitId ? "/customer/units/" + unitId + "?page=" + page : "/customer/home";
  }
  if (type === "service") return "/customer/services";
  if (["track your order status", "track live activity"].includes(title)) return "/customer/orders";
  if (["welcome to aeropulse", "welcome back to aeropulse"].includes(title)) return "/customer/shop";
  if (["/settings", "/customer/settings"].includes(path)) return "/customer/settings";
  if (path === "/shop") return "/customer/shop";
  if (path === "/get-the-app") return "/customer/services";
  if (["/customer/shop", "/customer/home", "/customer/faq", "/customer/chat"].includes(path)) return route;
  return "";
}
