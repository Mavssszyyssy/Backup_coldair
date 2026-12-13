import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import CommerceOverview from "../../common/CommerceOverview";
import { useUser } from "../../../context/UserContext";
import { validateLocalPhMobile } from "../../../utils/phMobileValidation";
import { validateFullName } from "../../../domain/personNameValidation";
import { translateText } from "../../../utils/customerI18n";
import SuperAdminLayout from "../Common/SuperAdminLayout";
import SuperAdminAccounts from "./SuperAdminAccounts";
import "../superAdminShared.css";
import "./SuperAdminDashboard.css";

function SuperAdminDashboard() {
  const [searchParams, setSearchParams] = useSearchParams();
  const showAccounts = searchParams.get("tab") === "accounts";
  const requestedView = searchParams.get("view");
  const accountView = ["pending", "audit", "activity", "history"].includes(requestedView) ? requestedView : "directory";
  const { user, updateProfile, currentLanguage } = useUser();
  const t = (value) => translateText(value, currentLanguage);
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: user?.name || "", phone: user?.phone || "", address: user?.address || "" });
  const [formError, setFormError] = useState("");

  const openEdit = () => {
    setForm({ name: user?.name || "", phone: user?.phone || "", address: user?.address || "" });
    setFormError("");
    setIsEditing(true);
  };
  const onSave = async (event) => {
    event.preventDefault();
    if (saving) return;
    const nameError = form.name === user?.name ? "" : validateFullName(form.name);
    if (nameError) { setFormError(nameError); return; }
    const phoneError = validateLocalPhMobile(form.phone);
    if (phoneError) {
      setFormError(phoneError);
      return;
    }
    setSaving(true);
    try {
      const { name, ...details } = form;
      await updateProfile(name === user?.name ? details : form);
      setIsEditing(false);
    } catch (saveError) {
      setFormError(saveError?.message || "Unable to update the profile.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <SuperAdminLayout title={t("Superadmin Dashboard")}>
      <div className="commerce-dashboard super-commerce-dashboard">
        <nav className="commerce-tabs super-dashboard-navigation" aria-label={t("Dashboard sections")}>
          <button type="button" aria-pressed={!showAccounts} className={!showAccounts ? "active" : ""} onClick={() => setSearchParams({})}>{t("Analytics")}</button>
          <button type="button" aria-pressed={showAccounts} className={showAccounts ? "active" : ""} onClick={() => setSearchParams({ tab: "accounts" })}>{t("Account Management")}</button>
        </nav>
        {showAccounts && <SuperAdminAccounts key={accountView} t={t} view={accountView} onViewChange={(view) => setSearchParams({ tab: "accounts", view })} />}
        <div hidden={showAccounts}>
          <CommerceOverview executive active={!showAccounts} t={t} tools={
            <div className="overview-actions">
              <Link to="/superadmin/branches">{t("Branch management")}</Link>
              <Link to="/superadmin/inventory">{t("Inventory risk")}</Link>
              <Link to="/superadmin/alerts">{t("Operations alerts")}</Link>
              <button type="button" onClick={openEdit}>{t("Edit executive profile")}</button>
            </div>
          } />
        </div>
      </div>

      {isEditing ? (
        <div className="app-modal-overlay" onClick={() => setIsEditing(false)}>
          <form className="app-modal-card" onSubmit={onSave} onClick={(event) => event.stopPropagation()}>
            <h3>{t("Edit Super Admin Profile")}</h3>
            <input maxLength={41} value={form.name} onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))} placeholder={t("Name")} />
            <input
              aria-label={t("Phone number")}
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              maxLength={11}
              value={form.phone}
              onChange={(event) => {
                const value = event.target.value;
                if (!/^\d*$/.test(value)) {
                  setFormError('Phone number must contain digits only.');
                  return;
                }
                setForm((prev) => ({ ...prev, phone: value.slice(0, 11) }));
                setFormError("");
              }}
              placeholder="09XXXXXXXXX"
            />
            {formError ? <p className="app-modal-error" role="alert">{t(formError)}</p> : <small className="app-modal-help">{t("Use exactly 11 digits (09XXXXXXXXX).")}</small>}
            <input maxLength={220} value={form.address} onChange={(event) => setForm((prev) => ({ ...prev, address: event.target.value }))} placeholder={t("Address")} />
            <div className="app-modal-actions"><button type="button" onClick={() => setIsEditing(false)}>{t("Cancel")}</button><button type="submit" disabled={saving}>{t(saving ? "Saving..." : "Save Changes")}</button></div>
          </form>
        </div>
      ) : null}
    </SuperAdminLayout>
  );
}

export default SuperAdminDashboard;
