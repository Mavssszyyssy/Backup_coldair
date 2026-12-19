import { formatBusinessDateTime } from "../../../utils/dateTime";

export const ACCOUNT_AUDIT_VIEWS = {
  activity: "System activity",
  history: "Account history",
  audit: "Deletion activity",
};

const COLUMNS = {
  activity: ["Date", "Action", "Branch", "Details", "Performed by"],
  history: ["Username", "Email", "Role", "Date created", "Most recent sign-in"],
  audit: ["Date", "Action", "Account", "Role", "Performed by"],
};

const EVENTS = {
  inventory_change_requested: "Inventory change requested",
  inventory_change_approved: "Inventory change approved",
  inventory_change_rejected: "Inventory change rejected",
  inventory_direct_update: "Inventory updated",
  restock_order_created: "Restock order created",
  restock_order_signalled: "Restock order signalled",
  restock_order_received: "Restock order received",
  restock_order_cancelled: "Restock order cancelled",
  product_created: "Product created",
  product_updated: "Product updated",
  product_deleted: "Product deleted",
  low_stock_alert: "Low stock alert",
  user_registered: "Account created",
  user_login: "Sign-in recorded",
  user_logout: "Sign-out recorded",
  user_password_reset: "Password reset recorded",
  user_activity: "User activity",
  account_deletion_requested: "Deletion requested",
  account_deletion_approved: "Deletion approved",
  account_deletion_rejected: "Deletion rejected",
  order_refund_review_updated: "Refund review updated",
  order_cancellation_requested: "Order cancellation requested",
  order_lifecycle_updated: "Order status updated",
};

const ENTITIES = {
  user: "Account",
  order: "Order",
  product: "Product",
  inventory_change_request: "Inventory change request",
  restock_order: "Restock order",
  task: "Work order",
  service_request: "Service request",
  parts_request: "Parts request",
  reorder_request: "Reorder request",
  unit: "AC unit",
  notification: "Notification",
  contact_message: "Support inquiry",
  activity: "User activity",
};

export default function SuperAdminAccountAudit({ view, rows, t, roleLabel }) {
  return (
    <table className={`commerce-table super-accounts-${view}-table`}>
      <thead><tr>{COLUMNS[view].map((label) => <th key={label} scope="col">{t(label)}</th>)}</tr></thead>
      <tbody>{rows.map((entry) => view === "history" ? (
        <tr key={entry.id}>
          <td>{entry.username || "—"}</td>
          <td>{entry.email || "—"}</td>
          <td>{roleLabel(entry.role)}</td>
          <td>{formatBusinessDateTime(entry.createdAt) || t("Date unavailable")}</td>
          <td>{formatBusinessDateTime(entry.lastLogin) || t("No sign-in recorded")}</td>
        </tr>
      ) : (
        <tr key={entry.id}>
          <td>{formatBusinessDateTime(entry.timestamp) || t("Date unavailable")}</td>
          <td>{t(EVENTS[entry.action] || entry.action)}</td>
          {view === "activity" ? <>
            <td>{entry.branch || "—"}</td>
            <td>
              {entry.description || t(ENTITIES[entry.entityType] || "Record")}
              {(entry.username || entry.entityId) && <small>{entry.username || <code>{entry.entityId}</code>}</small>}
            </td>
          </> : <>
            <td>{entry.username || <><span>{t("Account ID")}</span> <code>{entry.accountId}</code></>}</td>
            <td>{roleLabel(entry.role)}</td>
          </>}
          <td>{entry.actor || entry.actorId || t("Unavailable")}</td>
        </tr>
      ))}</tbody>
    </table>
  );
}
