import { ArrowsClockwise, CalendarBlank, ChartLineUp, MapPin, Receipt, ShoppingCart, Wallet } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { apiRequest } from "../../config/api";
import { availableRevenueIntervals, buildRevenueTimeline, dashboardDatePreset } from "../../domain/commerceTimeline";
import { dashboardFilterQuery, validateDashboardDates } from "../../domain/dashboardFilters";
import { paymentMethodLabel } from "../../domain/paymentMethodLabel";
import { formatBusinessDate, formatBusinessDateKey } from "../../utils/dateTime";
import { BranchPerformance, DonutChart, formatCurrency, OrderStageBreakdown, ProductPerformance, SalesTrendChart, TechnicianPerformance } from "./CommerceAnalytics";
import LoadingSkeleton from "./LoadingSkeleton";
import SearchableSelect from "./SearchableSelect";
import "./commerceOverview.css";

const PRESETS = [["all", "All dates"], ["30days", "Last 30 days"], ["month", "This month"], ["year", "Year to date"], ["custom", "Custom range"]];
const formatter = new Intl.NumberFormat("en-PH");
const count = (value) => formatter.format(Number(value || 0));
const currencyInCents = (value) => Math.round(Number(value || 0) * 100);

function friendlyPayments(methods = []) {
  const totals = new Map();
  for (const method of methods) {
    const code = String(method.label || "OTHER").trim();
    const knownLabel = paymentMethodLabel(code);
    const label = knownLabel !== paymentMethodLabel("") ? knownLabel
      : ["other", "paymongo", "xendit", ""].includes(code.toLowerCase()) ? "Payment method not recorded" : code;
    totals.set(label, (totals.get(label) || 0) + currencyInCents(method.revenue));
  }
  return [...totals].map(([label, cents]) => ({ label, revenue: cents / 100 })).sort((a, b) => b.revenue - a.revenue);
}

function Panel({ title, description, className = "", children }) {
  return (
    <section className={`commerce-panel overview-panel ${className}`}>
      <header className="commerce-panel-header">
        <div><h2>{title}</h2>{description && <p>{description}</p>}</div>
      </header>
      {children}
    </section>
  );
}

function Kpi({ icon: Icon, label, value, context, primary = false }) {
  return (
    <div className={`commerce-kpi overview-kpi${primary ? " overview-kpi--primary" : ""}`}>
      <div><span>{label}</span><Icon className="overview-kpi-icon" size={18} aria-hidden="true" /></div>
      <strong>{value}</strong>
      <small>{context}</small>
    </div>
  );
}

export default function CommerceOverview({ executive = false, active = true, assignedBranch, tools, t }) {
  const [branch, setBranch] = useState("all");
  const [branches, setBranches] = useState([]);
  const [preset, setPreset] = useState("all");
  const [dateDraft, setDateDraft] = useState({ from: "", to: "" });
  const [range, setRange] = useState(null);
  const [dateError, setDateError] = useState("");
  const [preferredInterval, setPreferredInterval] = useState("monthly");
  const [metric, setMetric] = useState("sales");
  const [dashboard, setDashboard] = useState(null);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(false);
  const forceRefresh = useRef(false);

  const today = formatBusinessDateKey();
  const path = dashboardFilterQuery({ branch, ...range });
  const scope = executive ? path : `${assignedBranch || ""}|${path}`;

  useEffect(() => {
    if (!active || !executive) return;
    let mounted = true;
    apiRequest("/branches").then((result) => {
      if (mounted && Array.isArray(result.branches)) setBranches(result.branches);
    }).catch(() => {});
    return () => { mounted = false; };
  }, [active, executive]);

  useEffect(() => {
    if (!active) return;
    let mounted = true;
    let cached;
    setError("");
    setLoading(true);
    const show = (result, time = Date.now()) => {
      if (mounted) setDashboard({ ...result, scope, updatedAt: new Date(time) });
    };
    const fresh = forceRefresh.current;
    forceRefresh.current = false;
    apiRequest(path, {
      ...(fresh ? { fresh: true } : {}),
      onCached: (result, time) => { cached = result; show(result, time); },
    }).then((result) => {
      if (result !== cached) show(result);
    }).catch((failure) => {
      if (!mounted) return;
      if ([401, 403].includes(failure.status)) setDashboard(null);
      setError(failure.message || "Unable to load live analytics.");
    }).finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [active, path, scope, refresh]);

  const setDatePreset = (next) => {
    setPreset(next);
    setDateError("");
    if (next === "custom") {
      setDateDraft(range || { from: "", to: "" });
      return;
    }
    setPreferredInterval(next === "30days" || next === "month" ? "daily" : "monthly");
    setRange(dashboardDatePreset(next, today));
  };
  const applyDates = (event) => {
    event.preventDefault();
    const validation = validateDashboardDates(dateDraft.from, dateDraft.to, today);
    setDateError(validation);
    if (!validation) {
      setPreferredInterval(availableRevenueIntervals(dateDraft)[0]);
      setRange({ ...dateDraft });
    }
  };

  const current = dashboard?.scope === scope ? dashboard : null;
  const stats = current?.stats;
  const analytics = current?.analytics || {};
  const stages = analytics.orderStages || [];
  const branchResults = analytics.branches || [];
  const payments = friendlyPayments(analytics.paymentMethods);
  const acquisitions = analytics.customerAcquisition || [];
  const registrations = acquisitions.reduce((sum, item) => sum + Number(item.count || 0), 0);
  const allOrders = Number(stats?.totalOrders || 0) + Number(stats?.cancelledOrders || 0);
  const missingTotals = stats && (stats.cancelledOrders == null || (executive && stats.customerAcquisitionTotal == null));
  const cents = currencyInCents(stats?.totalSales);
  const mismatch = stats && !missingTotals && (
    allOrders !== stages.reduce((sum, item) => sum + Number(item.count || 0), 0)
    || Number(stats.cancelledOrders) !== Number(stages.find((item) => item.key === "cancelled")?.count || 0)
    || allOrders !== branchResults.reduce((sum, item) => sum + Number(item.allOrders ?? item.orders ?? 0), 0)
    || Math.abs(cents - branchResults.reduce((sum, item) => sum + currencyInCents(item.revenue), 0)) > Math.floor(branchResults.length / 2)
    || Math.abs(cents - payments.reduce((sum, item) => sum + currencyInCents(item.revenue), 0)) > Math.floor((analytics.paymentMethods?.length || 0) / 2)
    || (executive && registrations !== Number(stats.customerAcquisitionTotal))
  );
  const intervals = availableRevenueIntervals(range);
  const interval = intervals.includes(preferredInterval) ? preferredInterval : intervals[0];
  const timeline = buildRevenueTimeline(analytics.sales?.[interval], interval, range);
  const branchLabel = executive ? branch === "all" ? t("All branches") : branch
    : stats?.branchLabel || assignedBranch || t("Assigned branch");
  const scopeLabel = range ? `${formatBusinessDate(range.from)} – ${formatBusinessDate(range.to)}` : t("All recorded dates");
  const reportWindow = timeline.from && `${formatBusinessDate(timeline.from)} – ${formatBusinessDate(timeline.to)}`;

  return (
    <div className="commerce-overview">
      <div className="overview-toolbar">
        <header className="overview-heading">
          <div>
            <h2>{t("Sales and operations overview")}</h2>
            <div className="overview-scope">
              <span><MapPin size={16} aria-hidden="true" />{branchLabel}</span>
              <span><CalendarBlank size={16} aria-hidden="true" />{scopeLabel}</span>
            </div>
          </div>
          <div className="overview-status">
            <span aria-live="polite">
              {error ? t("Unable to refresh data") : current?.updatedAt ? `${t("Updated")} ${current.updatedAt.toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit" })}` : t("Loading latest data...")}
            </span>
            <button type="button" disabled={loading} onClick={() => { forceRefresh.current = true; setRefresh((value) => value + 1); }}>
              <ArrowsClockwise size={16} aria-hidden="true" />{t("Refresh")}
            </button>
          </div>
        </header>

        <form className="overview-filters" aria-label={t("Dashboard filters")} onSubmit={applyDates}>
          {executive && <label className="overview-branch">{t("Branch")}<SearchableSelect value={branch} onChange={(event) => setBranch(event.target.value)}>
            <option value="all">{t("All Branches")}</option>
            {branches.map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}
          </SearchableSelect></label>}
          <div className="overview-control-group">
            <span>{t("Reporting dates")}</span>
            <div className="overview-segmented" role="group" aria-label={t("Reporting dates")}>
              {PRESETS.map(([key, label]) => <button type="button" key={key} aria-pressed={preset === key} onClick={() => setDatePreset(key)}>{t(label)}</button>)}
            </div>
          </div>
          {preset === "custom" && <div className="overview-custom">
            <label>{t("From Date")}<input type="date" max={today} value={dateDraft.from} onChange={(event) => setDateDraft((draft) => ({ ...draft, from: event.target.value }))} /></label>
            <label>{t("To Date")}<input type="date" max={today} value={dateDraft.to} onChange={(event) => setDateDraft((draft) => ({ ...draft, to: event.target.value }))} /></label>
            <button type="submit">{t("Apply range")}</button>
            <button type="button" onClick={() => setDatePreset("all")}>{t("Clear range")}</button>
            {dateError && <p role="alert">{t(dateError)}</p>}
          </div>}
        </form>
      </div>

      {error && <div className="commerce-error" role="alert">{t(error)}</div>}
      {missingTotals && <div className="commerce-error" role="alert">{t("The dashboard API response is missing reconciliation fields. Check that the web app is connected to the current backend before using these figures.")}</div>}
      {mismatch && <div className="commerce-error" role="alert">{t("Analytics totals do not match the breakdown for this branch and date range. Refresh or contact support before using these figures for a decision.")}</div>}
      {!executive && tools && <Panel title={t("Operations")} className="overview-panel--actions">{tools}</Panel>}
      {stats ? <>
        <div className="commerce-kpi-grid overview-kpis">
          <Kpi icon={Wallet} primary label={t("Paid revenue")} value={formatCurrency(stats.totalSales)} context={t("Paid orders, excluding cancellations")} />
          <Kpi icon={ShoppingCart} label={t("All orders")} value={count(allOrders)} context={`${count(stats.cancelledOrders)} ${t("cancelled orders")}`} />
          <Kpi icon={Receipt} label={t("Paid orders")} value={count(stats.paidOrders)} context={t("Successfully paid, excluding cancellations")} />
          <Kpi icon={ChartLineUp} label={t("Average order value")} value={formatCurrency(stats.averageOrderValue)} context={t("Paid revenue ÷ paid orders")} />
        </div>

        <div className="overview-grid overview-grid--lead">
          <Panel title={t("Sales trend")} description={reportWindow || scopeLabel} className="overview-panel--trend">
            <div className="overview-chart-controls">
              <div className="overview-segmented" role="group" aria-label={t("Chart metric")}>
                <button type="button" aria-pressed={metric === "sales"} onClick={() => setMetric("sales")}>{t("Paid revenue")}</button>
                <button type="button" aria-pressed={metric === "orders"} onClick={() => setMetric("orders")}>{t("Paid orders")}</button>
              </div>
              <div className="overview-segmented overview-intervals" role="group" aria-label={t("Chart interval")}>
                {intervals.map((item) => <button type="button" key={item} aria-pressed={interval === item} onClick={() => setPreferredInterval(item)}>{t(item)}</button>)}
              </div>
            </div>
            <SalesTrendChart data={timeline.rows} period={interval} metric={metric} t={t} />
            <p className="overview-source-note">{t("Uses the payment or cash collection date when recorded. Otherwise it uses the order date.")}</p>
          </Panel>
          <Panel title={t("Order pipeline")} description={t("Current status of orders in the reporting scope.")}>
            <OrderStageBreakdown data={stages} t={t} />
          </Panel>
        </div>

        <div className="overview-grid overview-grid--pair">
          <Panel title={t("Payment mix")} description={t("Share of paid revenue by payment method.")}>
            <DonutChart title={t("Payment mix")} caption={t("paid revenue")} data={payments} valueKey="revenue" valueFormatter={formatCurrency} t={t} />
          </Panel>
          <Panel title={t("Top products by item sales")} description={t("Item subtotals from paid orders, before order-level adjustments.")}>
            <ProductPerformance products={analytics.topProducts} t={t} />
          </Panel>
        </div>

        <Panel title={t("Branch performance")} description={t("Orders by stock source branch. Paid revenue excludes cancelled orders.")}>
          <BranchPerformance branches={branchResults} t={t} />
        </Panel>

        <div className="overview-grid overview-grid--pair">
          <Panel title={t("Current operations")} description={t("A current snapshot for the selected branch.")}>
            <dl className="overview-snapshot">
              <div><dt>{t(executive ? "Customer accounts" : "Open work orders")}</dt><dd>{count(executive ? stats.customers : stats.pendingTasks)}</dd></div>
              <div><dt>{t(executive ? "Accounts signed in during the past 24 hours" : "Active technicians")}</dt><dd>{count(executive ? stats.recentlyActiveUsers : stats.activeTechnicians)}</dd></div>
            </dl>
            <h3>{t("Technician output this month")}</h3>
            <TechnicianPerformance technicians={analytics.technicianKPIs} t={t} />
          </Panel>
          {executive && <Panel title={t("Customer acquisition")}
            description={`${count(registrations)} ${t("customers in the chart. Link tags are recorded, not independently verified; untracked signups are not attributed to marketing.")}`}>
            <DonutChart title={t("Customer acquisition")} canonicalTitle="Customer acquisition" caption={t("customers")} data={acquisitions}
              emptyText={t("No customer registrations match this branch and date range.")} t={t} />
          </Panel>}
        </div>
      </> : !error && <LoadingSkeleton label={t("Loading analytics for the selected scope…")} variant="cards" />}

      {executive && tools && <Panel title={t("Executive controls")} className="overview-panel--actions">{tools}</Panel>}
    </div>
  );
}
