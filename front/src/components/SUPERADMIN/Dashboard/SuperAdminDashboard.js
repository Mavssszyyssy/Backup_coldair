import SearchableSelect from "../../common/SearchableSelect";
import LoadingSkeleton from "../../common/LoadingSkeleton";
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import {
  BranchPerformance,
  DonutChart,
  formatCurrency,
  ProductPerformance,
  SalesTrendChart,
  TechnicianPerformance,
} from "../../common/CommerceAnalytics";
import { apiRequest } from "../../../config/api";
import { dashboardFilterQuery, validateDashboardDates } from "../../../domain/dashboardFilters";
import { useUser } from "../../../context/UserContext";
import { validateLocalPhMobile } from "../../../utils/phMobileValidation";
import { validateFullName } from "../../../domain/personNameValidation";
import { formatBusinessDate } from "../../../utils/dateTime";
import { translateText } from "../../../utils/customerI18n";
import SuperAdminLayout from "../Common/SuperAdminLayout";
import SuperAdminAccounts from "./SuperAdminAccounts";
import "../superAdminShared.css";
import "./SuperAdminDashboard.css";

const PERIODS = ["daily", "monthly", "quarterly", "custom"];

function Panel({ title, description, action, children }) {
  return (
    <section className="commerce-panel">
      <div className="commerce-panel-header">
        <div><h2>{title}</h2>{description ? <p>{description}</p> : null}</div>
        {action}
      </div>
      {children}
    </section>
  );
}

function KpiCard({ label, value, detail, tone }) {
  return <div className={`commerce-kpi commerce-kpi--${tone}`}><span>{label}</span><strong>{value}</strong><small>{detail}</small></div>;
}

function SuperAdminDashboard() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const showAccounts = searchParams.get("tab") === "accounts";
  const requestedView = searchParams.get("view");
  const accountView = ["pending", "audit"].includes(requestedView) ? requestedView : "directory";
  const { user, updateProfile, currentLanguage } = useUser();
  const t = (value) => translateText(value, currentLanguage);
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [period, setPeriod] = useState("monthly");
  const [branch, setBranch] = useState('all');
  const [branches, setBranches] = useState([]);
  const [dateDraft, setDateDraft] = useState({ from: '', to: '' });
  const [dateRange, setDateRange] = useState(null);
  const [dateError, setDateError] = useState('');
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const [dashboard, setDashboard] = useState({ stats: null, analytics: null });
  const [error, setError] = useState("");
  const [updatedAt, setUpdatedAt] = useState(null);
  const [form, setForm] = useState({ name: user?.name || "", phone: user?.phone || "", address: user?.address || "" });
  const [formError, setFormError] = useState("");
  const scopeKey = `${branch}|${dateRange?.from || ''}|${dateRange?.to || ''}`;

  useEffect(() => {
    if (showAccounts) return;
    let mounted = true;
    setError("");
    let snapshot;
    const showDashboard = (result, loadedAt = Date.now()) => {
      if (!mounted) return;
      setDashboard({ stats: result.stats || null, analytics: result.analytics || null, scopeKey });
      setUpdatedAt(new Date(loadedAt));
    };
    apiRequest(dashboardFilterQuery({ branch, ...(dateRange || {}) }), {
      onCached: (result, loadedAt) => {
        snapshot = result;
        showDashboard(result, loadedAt);
      },
    })
      .then((result) => {
        if (!mounted) return;
        if (result !== snapshot) showDashboard(result);
        setError("");
      })
      .catch((loadError) => {
        if (!mounted) return;
        if ([401, 403].includes(loadError?.status)) setDashboard({ stats: null, analytics: null });
        setError(loadError?.message || "Unable to load global commerce analytics.");
      });
    return () => { mounted = false; };
  }, [branch, dateRange, scopeKey, showAccounts]);

  useEffect(() => {
    if (showAccounts) return;
    let mounted = true;
    apiRequest('/branches').then((result) => { if (mounted) setBranches(Array.isArray(result.branches) ? result.branches : []); }).catch(() => {});
    return () => { mounted = false; };
  }, [showAccounts]);

  const applyDateRange = (event) => {
    event.preventDefault();
    const validation = validateDashboardDates(dateDraft.from, dateDraft.to, today);
    setDateError(validation);
    if (!validation) setDateRange({ ...dateDraft });
  };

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

  const scopedDashboard = dashboard.scopeKey === scopeKey ? dashboard : null;
  const stats = scopedDashboard?.stats || {};
  const analytics = scopedDashboard?.analytics || {};
  const completedOrders = Number(analytics.orderStages?.find((item) => item.key === 'complete')?.count || 0);
  const pipelineCancelled = Number(analytics.orderStages?.find((item) => item.key === 'cancelled')?.count || 0);
  const pipelineTotal = Array.isArray(analytics.orderStages) ? analytics.orderStages.reduce((sum, item) => sum + Number(item.count || 0), 0) : 0;
  const branchTotal = Array.isArray(analytics.branches) ? analytics.branches.reduce((sum, item) => sum + Number(item.allOrders ?? item.orders ?? 0), 0) : 0;
  const acquisitionChartTotal = Array.isArray(analytics.customerAcquisition) ? analytics.customerAcquisition.reduce((sum, item) => sum + Number(item.count || 0), 0) : 0;
  const cancelledMismatch = scopedDashboard?.stats && Number.isFinite(Number(stats.cancelledOrders)) && pipelineCancelled !== Number(stats.cancelledOrders);
  const pipelineMismatch = scopedDashboard?.stats && Number.isFinite(Number(stats.cancelledOrders)) && (pipelineTotal !== Number(stats.totalOrders || 0) + Number(stats.cancelledOrders) || pipelineTotal !== branchTotal);
  const acquisitionMismatch = scopedDashboard?.stats && Number.isFinite(Number(stats.customerAcquisitionTotal)) && acquisitionChartTotal !== Number(stats.customerAcquisitionTotal);
  const incompleteApi = scopedDashboard?.stats && (stats.cancelledOrders == null || stats.customerAcquisitionTotal == null);
  const pendingOrders = Math.max(0, Number(stats.totalOrders || 0) - completedOrders);
  const rangeLabel = dateRange ? `${formatBusinessDate(dateRange.from)} ${t("to")} ${formatBusinessDate(dateRange.to)}` : t("All recorded dates");
  const trendPeriod = period === "custom" ? (dateRange && (Date.parse(dateRange.to) - Date.parse(dateRange.from)) / 86400000 > 31 ? "monthly" : "daily") : period;
  const trendLimit = dateRange ? Infinity : { daily: 14, monthly: 12, quarterly: 8 }[trendPeriod];
  const trendData = analytics.sales?.[trendPeriod] || [];

  return (
    <SuperAdminLayout title={t("Superadmin Dashboard")}>
      <div className="commerce-dashboard super-commerce-dashboard">
        <nav className="commerce-tabs super-dashboard-navigation" aria-label={t("Dashboard sections")}>
          <button type="button" aria-pressed={!showAccounts} className={!showAccounts ? "active" : ""} onClick={() => setSearchParams({})}>{t("Analytics")}</button>
          <button type="button" aria-pressed={showAccounts} className={showAccounts ? "active" : ""} onClick={() => setSearchParams({ tab: "accounts" })}>{t("Account Management")}</button>
        </nav>
        {showAccounts ? <SuperAdminAccounts key={accountView} t={t} view={accountView} onViewChange={(view) => setSearchParams({ tab: "accounts", view })} /> : <>
        <div className="commerce-dashboard-intro">
          <div>
            <h2>{t("Commerce analytics")}</h2>
            <p>{branch === "all" ? t("All branches") : branch} · {rangeLabel}</p>
          </div>
          <div className="commerce-updated">{scopedDashboard?.stats && updatedAt ? `${t('Updated')} ${updatedAt.toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit" })}` : error ? t("Unable to load this scope") : t("Loading latest data...")}</div>
        </div>

        {error ? <div className="commerce-error">{error}</div> : null}
        <form className="commerce-date-filter super-dashboard-filters" onSubmit={applyDateRange} aria-label={t("Dashboard filters")}>
          <label>{t("Branch")}<SearchableSelect value={branch} onChange={(event) => setBranch(event.target.value)}><option value="all">{t("All Branches")}</option>{branches.map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}</SearchableSelect></label>
          <div className="super-dashboard-periods" role="group" aria-label={t("Reporting period")}>
            <span>{t("Revenue chart interval and dates")}</span>
            <div className="commerce-tabs">{PERIODS.map((item) => <button key={item} type="button" aria-pressed={period === item} className={period === item ? "active" : ""} onClick={() => { setPeriod(item); if (item !== 'custom') { setDateRange(null); setDateError(''); } }}>{t(item === 'custom' ? 'Custom range' : item)}</button>)}</div>
          </div>
          {period === 'custom' ? <div className="super-dashboard-custom-dates"><label>{t("From Date")}<input type="date" max={today} value={dateDraft.from} onChange={(event) => setDateDraft((current) => ({ ...current, from: event.target.value }))} /></label><label>{t("To Date")}<input type="date" max={today} value={dateDraft.to} onChange={(event) => setDateDraft((current) => ({ ...current, to: event.target.value }))} /></label><button type="submit">{t("Apply range")}</button><button type="button" className="super-dashboard-clear" onClick={() => { setDateDraft({ from: '', to: '' }); setDateRange(null); setDateError(''); }}>{t("Clear range")}</button></div> : null}
          {period === 'custom' && dateError ? <span role="alert">{t(dateError)}</span> : null}
        </form>

        {scopedDashboard?.stats ? <>
        {incompleteApi ? <div className="commerce-error" role="alert">{t('The dashboard API response is missing reconciliation fields. Check that the web app is connected to the current backend before using these figures.')}</div> : null}
        {!incompleteApi && (cancelledMismatch || pipelineMismatch || acquisitionMismatch) ? <div className="commerce-error" role="alert">{t('Analytics totals do not match the breakdown for this branch and date range. Refresh or contact support before using these figures for a decision.')}</div> : null}
        <div className="commerce-kpi-grid">
          <KpiCard label={t("Paid revenue")} value={formatCurrency(stats.totalSales)} detail={t("Excludes cancelled orders")} tone="blue" />
          <KpiCard label={t("Paid orders")} value={Number(stats.paidOrders || 0).toLocaleString()} detail={t("Successfully paid, not cancelled")} tone="blue" />
          <KpiCard label={t("Average order value")} value={formatCurrency(stats.averageOrderValue)} detail={t("Paid revenue ÷ paid orders")} tone="violet" />
          <KpiCard label={t("Recorded signups")} value={acquisitionChartTotal.toLocaleString()} detail={t("Customer registrations in this scope")} tone="violet" />
          <KpiCard label={t("Non-cancelled orders")} value={Number(stats.totalOrders || 0).toLocaleString()} detail={t("Includes completed and pending orders")} tone="green" />
          <KpiCard label={t("Completed orders")} value={completedOrders.toLocaleString()} detail={t("Fulfillment complete")} tone="green" />
          <KpiCard label={t("Pending orders")} value={pendingOrders.toLocaleString()} detail={t("Not completed or cancelled")} tone="amber" />
          <KpiCard label={t("Cancelled orders")} value={Number(stats.cancelledOrders || 0).toLocaleString()} detail={t("Excluded from paid revenue")} tone="red" />
        </div>

        <div className="commerce-analytics-grid">
          <Panel title={t("Paid revenue trend")} description={dateRange
            ? `${t(trendPeriod)} · ${rangeLabel}`
            : `${t(trendPeriod)} · ${t("Up to")} ${trendLimit} ${t("most recent periods with paid orders")}`}>
            <SalesTrendChart data={trendData} period={trendPeriod} limit={trendLimit} t={t} />
            <p className="super-analytics-note">{t("Uses the payment or cash collection date when recorded. Otherwise it uses the order date.")}</p>
          </Panel>
          <Panel title={t("Order pipeline")} description={t("All orders in the selected branch and date range, including cancelled orders, by current fulfillment stage.")}><DonutChart title={t("Order pipeline")} canonicalTitle="Order pipeline" caption={t("orders")} data={analytics.orderStages} t={t} /></Panel>
        </div>

        <div className="commerce-analytics-grid">
          <Panel title={t("Top products by paid revenue")} description={t("Highest earning product lines from paid orders.")}><ProductPerformance products={analytics.topProducts} t={t} /></Panel>
          <Panel title={t("Payment mix")} description={t("Paid revenue split by payment method.")}><DonutChart title={t("Payment mix")} caption={t("paid revenue")} data={analytics.paymentMethods} valueKey="revenue" valueFormatter={formatCurrency} t={t} /></Panel>
        </div>

        <Panel title={t("Branch performance")} description={t("Orders by stock source branch. Paid revenue excludes cancelled orders.")}><BranchPerformance branches={analytics.branches} t={t} /></Panel>

        <div className="commerce-analytics-grid">
          <Panel title={t("Customer acquisition")} description={`${acquisitionChartTotal.toLocaleString()} ${t("customers in the chart. Link tags are recorded, not independently verified; untracked signups are not attributed to marketing.")}`}><DonutChart title={t("Customer acquisition")} canonicalTitle="Customer acquisition" caption={t("customers")} data={analytics.customerAcquisition} emptyText={t("No customer registrations match this branch and date range.")} t={t} /></Panel>
          <Panel title={t("Current branch snapshot")} description={t("These figures use the branch filter and reflect current activity.")}>
            <dl className="super-analytics-snapshot">
              <div><dt>{t("Customer accounts")}</dt><dd>{Number(stats.customers || 0).toLocaleString()}</dd></div>
              <div><dt>{t("Accounts signed in during the past 24 hours")}</dt><dd>{Number(stats.recentlyActiveUsers || 0).toLocaleString()}</dd></div>
            </dl>
            <h3>{t("Technician output this month")}</h3>
            <TechnicianPerformance technicians={analytics.technicianKPIs} t={t} />
          </Panel>
        </div>
        </> : !error ? <LoadingSkeleton label={t("Loading analytics for the selected scope…")} variant="cards" /> : null}
        <section className="commerce-panel commerce-actions-panel">
          <div className="commerce-panel-header"><h2>{t("Executive controls")}</h2></div>
          <div className="commerce-action-grid">
            <button type="button" onClick={() => navigate("/superadmin/branches")}>{t("Branch management")}</button>
            <button type="button" onClick={() => navigate("/superadmin/inventory")}>{t("Inventory risk")}</button>
            <button type="button" onClick={() => navigate("/superadmin/alerts")}>{t("Operations alerts")}</button>
          </div>
          <button className="super-profile-button" type="button" onClick={openEdit}>{t("Edit executive profile")}</button>
        </section>
        </>}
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
