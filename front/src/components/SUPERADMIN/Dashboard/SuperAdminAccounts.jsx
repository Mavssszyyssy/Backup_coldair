import { useEffect, useRef, useState } from "react";
import { apiRequest } from "../../../config/api";
import { formatBusinessDateTime } from "../../../utils/dateTime";
import { confirmDialog } from "../../../utils/dialog";

const FILTER_ROLES = [
  ["customer", "Customer"], ["technician", "Technician"], ["admin", "Admin"],
  ["superadmin", "Superadmin"],
];
const DISPLAY_ROLES = [...FILTER_ROLES, ["manager", "Manager"], ["owner", "Owner"]];
const REGISTRATION_PLATFORMS = {
  android_app: "Android app",
  ios_app: "iOS app",
  mobile_web: "Mobile web",
  tablet_web: "Tablet web",
  desktop_web: "Desktop web",
  web: "Web browser",
  staff_created: "Created by staff",
};
const REGISTRATION_BROWSERS = {
  chrome: "Chrome",
  edge: "Edge",
  firefox: "Firefox",
  opera: "Opera",
  safari: "Safari",
  samsung_internet: "Samsung Internet",
};
const EVENTS = {
  account_deletion_requested: "Deletion requested",
  account_deletion_approved: "Deletion approved",
  account_deletion_rejected: "Deletion rejected",
};

export default function SuperAdminAccounts({ t, view, onViewChange }) {
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const actionInProgress = useRef(false);
  const audit = view === "audit";
  const pending = view === "pending";
  const url = audit
    ? `/users/account-directory/audit?page=${page}`
    : `/users/account-directory?${new URLSearchParams({ page, role, search, pending })}`;
  const data = result?.url === url ? result.data : null;
  const rows = (audit ? data?.logs : data?.accounts) || [];
  const pages = Math.max(1, Math.ceil((data?.total || 0) / (data?.pageSize || 25)));
  const roleLabel = (value) => t(DISPLAY_ROLES.find(([key]) => key === value)?.[1] || value || "Unknown");

  useEffect(() => {
    let active = true;
    setError("");
    apiRequest(url, { fresh: true })
      .then((data) => {
        if (!active) return;
        const lastPage = Math.max(1, Math.ceil(data.total / data.pageSize));
        if (page > lastPage && !(data.logs || data.accounts || []).length) {
          setPage(lastPage);
          return;
        }
        setResult({ url, data });
      })
      .catch((failure) => {
        if (!active) return;
        if ([401, 403].includes(failure.status)) setResult(null);
        setError(failure.message || "Unable to load account management.");
      });
    return () => { active = false; };
  }, [page, refresh, url]);

  const selectView = (next) => {
    setPage(1);
    setNotice("");
    onViewChange(next);
  };

  const review = async (account, decision) => {
    if (actionInProgress.current) return;
    const initiating = decision === "request";
    const approving = decision === "approve";
    const label = initiating ? "Request deletion" : approving ? "Approve deletion" : "Reject request";
    const detail = initiating ? "The account keeps its current status during review."
      : approving ? "The account will lose access and linked customer records will be anonymized. This cannot be undone."
        : "The account will remain unchanged and the decision will be recorded.";
    actionInProgress.current = true;
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const identity = [account.username, account.email].filter(Boolean).join(" · ") || account.id;
      const confirmed = await confirmDialog({
        title: t(label),
        message: `${identity} · ${t(detail)}`,
        confirmText: t(label),
        cancelText: t("Cancel"),
        destructive: approving,
      });
      if (!confirmed) return;
      const id = encodeURIComponent(account.id);
      if (initiating) {
        await apiRequest(`/users/account-directory/${id}/deletion-request`, { method: "POST" });
      } else {
        await apiRequest(`/users/account-directory/${id}/deletion-request`, {
          method: "PATCH",
          body: JSON.stringify({ decision, requestId: account.deletionRequestId }),
        });
      }
      setNotice(initiating ? "Deletion request submitted." : approving ? "Deletion approved." : "Deletion request rejected.");
      setResult(null);
      setRefresh((value) => value + 1);
    } catch (failure) {
      setError(failure.message || "Unable to update the deletion request.");
    } finally {
      actionInProgress.current = false;
      setBusy(false);
    }
  };

  return (
    <section className="commerce-panel super-accounts" aria-labelledby="super-accounts-heading">
      <div className="commerce-panel-header">
        <div>
          <h2 id="super-accounts-heading">{t("Account Management")}</h2>
          <p>{t("Find accounts across all branches, review deletion requests, and see past decisions.")}</p>
        </div>
        <button type="button" onClick={() => setRefresh((value) => value + 1)} disabled={busy}>{t("Refresh")}</button>
      </div>
      <nav className="commerce-tabs" aria-label={t("Account management views")}>
        {[["directory", "All accounts"], ["pending", "Deletion requests"], ["audit", "Account audit log"]].map(([key, label]) => (
          <button key={key} type="button" className={view === key ? "active" : ""} aria-pressed={view === key} disabled={busy} onClick={() => selectView(key)}>
            {t(label)}{key === "pending" && data?.pendingCount != null ? ` (${data.pendingCount})` : ""}
          </button>
        ))}
      </nav>
      {!audit && (
        <form className="commerce-date-filter super-accounts-filters" onSubmit={(event) => {
          event.preventDefault();
          setPage(1);
          setSearch(draft.trim());
        }}>
          <label>{t("Username or email")}<input type="search" maxLength={254} value={draft} onChange={(event) => setDraft(event.target.value)} /></label>
          <label>{t("Role")}<select value={role} onChange={(event) => { setPage(1); setRole(event.target.value); }}>
            <option value="">{t("All roles")}</option>
            {FILTER_ROLES.map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}
          </select></label>
          <button type="submit">{t("Search")}</button>
          {(draft || search || role) && <button type="button" onClick={() => { setPage(1); setDraft(""); setSearch(""); setRole(""); }}>{t("Clear filters")}</button>}
        </form>
      )}
      {notice && <p role="status">{t(notice)}</p>}
      {error && <p className="commerce-error" role="alert">{t(error)}</p>}
      {!data && !error && <p role="status">{t("Loading accounts…")}</p>}
      {data && (rows.length ? (
        <div className="commerce-table-wrap" tabIndex={0} aria-label={t(audit ? "Account audit log" : pending ? "Deletion requests" : "All accounts")}>
          <table className="commerce-table">
            {audit ? (
              <>
                <thead><tr>{["Date", "Action", "Account", "Role", "Performed by"].map((item) => <th key={item} scope="col">{t(item)}</th>)}</tr></thead>
                <tbody>{rows.map((entry) => <tr key={entry.id}>
                  <td>{formatBusinessDateTime(entry.timestamp)}</td>
                  <td>{t(EVENTS[entry.action] || entry.action)}</td>
                  <td>{entry.username || <><span>{t("Account ID")}</span> <code>{entry.accountId}</code></>}</td>
                  <td>{roleLabel(entry.role)}</td>
                  <td>{entry.actor || entry.actorId || t("Unavailable")}</td>
                </tr>)}</tbody>
              </>
            ) : (
              <>
                <thead><tr>{["Username", "Email", "Date created", "Registered from", "Role", "Status", "Deletion"].map((item) => <th key={item} scope="col">{t(item)}</th>)}</tr></thead>
                <tbody>{rows.map((account) => <tr key={account.id}>
                  <td>{account.username || "—"}</td>
                  <td>{account.email || "—"}</td>
                  <td>{formatBusinessDateTime(account.createdAt) || "—"}</td>
                  <td>
                    {t(REGISTRATION_PLATFORMS[account.registrationDevice?.platform] || "Unknown")}
                    {REGISTRATION_BROWSERS[account.registrationDevice?.browser] && (
                      <small>{REGISTRATION_BROWSERS[account.registrationDevice.browser]}</small>
                    )}
                  </td>
                  <td>{roleLabel(account.role)}</td>
                  <td>{t(account.status === "disabled" ? "Disabled" : "Active")}</td>
                  <td>
                    {account.deletionRequestedAt ? <>
                      <strong>{t("Pending review")}</strong>
                      <small>{formatBusinessDateTime(account.deletionRequestedAt)}</small>
                      <div className="super-accounts-row-actions">
                        <button type="button" disabled={busy || Boolean(account.deletionRestriction)} onClick={() => review(account, "approve")}>{t("Approve deletion")}</button>
                        <button type="button" disabled={busy} onClick={() => review(account, "reject")}>{t("Reject request")}</button>
                      </div>
                    </> : account.deletionRestriction
                      ? <small>{t(account.deletionRestriction)}</small>
                      : <button type="button" disabled={busy} onClick={() => review(account, "request")}>{t("Request deletion")}</button>}
                  </td>
                </tr>)}</tbody>
              </>
            )}
          </table>
        </div>
      ) : <p className="commerce-empty">{t(audit ? "No account deletion activity yet." : pending ? "No pending deletion requests match these filters." : "No accounts match these filters.")}</p>)}
      {data && <div className="super-accounts-pagination">
        <span>{data.total.toLocaleString()} {t(audit ? "events" : "accounts")} · {t("Page")} {page} {t("of")} {pages}</span>
        <div>
          <button type="button" disabled={page <= 1 || busy} onClick={() => setPage(page - 1)}>{t("Previous")}</button>
          <button type="button" disabled={page >= pages || busy} onClick={() => setPage(page + 1)}>{t("Next")}</button>
        </div>
      </div>}
    </section>
  );
}
