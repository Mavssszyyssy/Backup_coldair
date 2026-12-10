import { useState } from "react";
import "./commerceAnalytics.css";

const COLORS = ["#2563eb", "#7c3aed", "#059669", "#d97706", "#dc2626", "#0891b2", "#64748b"];
export const ORDER_STAGE_COLORS = Object.freeze({
  to_pay: "#b45309",
  to_deliver: "#1d4ed8",
  to_dispatch: "#6945bb",
  to_install: "#0e7490",
  for_rescheduling: "#b86a0b",
  complete: "#047857",
  cancelled: "#b91c1c",
  other_status: "#64748b",
});
const ACQUISITION_COLORS = Object.freeze({
  social_media: "#1d4ed8",
  paid_advertisement: "#7c3aed",
  friend_referral: "#047857",
  direct_organic: "#0e7490",
  walk_in: "#b45309",
  google: "#be185d",
  unknown: "#64748b",
});
export const segmentColor = (title, item, index) =>
  title === "Order pipeline" ? ORDER_STAGE_COLORS[item.key] || COLORS[index % COLORS.length]
    : title === "Customer acquisition" ? ACQUISITION_COLORS[item.key] || COLORS[index % COLORS.length]
      : COLORS[index % COLORS.length];

export const formatCurrency = (value) =>
  new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value || 0));

const compactNumber = new Intl.NumberFormat("en-PH", { notation: "compact", maximumFractionDigits: 1 });
const number = new Intl.NumberFormat("en-PH");
const axisStep = (max, count) => {
  const rough = Math.max(count ? 1 : 0.01, max / 4);
  const scale = 10 ** Math.floor(Math.log10(rough));
  const increment = [1, 2, 2.5, 5, 10].map((size) => size * scale).find((value) => value >= rough - Number.EPSILON);
  return count ? Math.ceil(increment) : Math.ceil(increment * 100 - 1e-9) / 100;
};

const labelForPeriod = (item, period, showYear = false) => {
  if (period === "daily") {
    return new Date(`${item.date}T00:00:00Z`).toLocaleDateString("en-PH", { month: "short", day: "numeric", timeZone: "UTC", ...(showYear ? { year: "numeric" } : {}) });
  }
  if (period === "monthly") {
    return new Date(`${item.month}-01T00:00:00Z`).toLocaleDateString("en-PH", { month: "short", timeZone: "UTC", ...(showYear ? { year: "numeric" } : {}) });
  }
  return item.quarter || "-";
};

export function SalesTrendChart({ data = [], period = "monthly", limit = Infinity, metric = "sales", t = (value) => value }) {
  const [selectedKey, setSelectedKey] = useState("");
  const [showTable, setShowTable] = useState(false);
  const values = Number.isFinite(limit) ? data.slice(-limit) : data;
  const keyFor = (item) => item.date || item.month || item.quarter;
  const spansYears = new Set(values.map((item) => keyFor(item)?.slice(0, 4)).filter(Boolean)).size > 1;
  if (!values.length) return <EmptyAnalytics text={t("No paid sales have been recorded for this period.")} />;
  const counts = metric === "orders";
  const metricLabel = t(counts ? "Paid orders" : "Paid revenue");
  const metricValue = (item) => Number(item[counts ? "orders" : "sales"] || 0);
  const formatAxis = (amount) => {
    if (counts) return compactNumber.format(amount);
    if (amount < 1000) return formatCurrency(amount);
    return `₱${compactNumber.format(amount)}`;
  };
  const step = axisStep(Math.max(...values.map(metricValue)), counts);
  const selected = values.find((item) => keyFor(item) === selectedKey) || values.at(-1);

  return (
    <div className="commerce-chart">
      <div className="commerce-chart-detail" aria-live="polite">
        <span>{t("Selected period")} · {labelForPeriod(selected, period, true)}</span>
        <strong>{formatCurrency(selected.sales)}</strong>
        <span>{number.format(selected.orders || 0)} {t("paid orders")}</span>
      </div>
      <div className="commerce-trend" role="group" aria-label={`${metricLabel} · ${t(period)}`}>
        <div className="commerce-trend-scale" aria-hidden="true">
          {[4, 3, 2, 1, 0].map((tick) => <span key={tick}>{formatAxis(tick * step)}</span>)}
        </div>
        <div className="commerce-bars" style={{ "--bucket-count": values.length }}>
          {values.map((item) => {
            const key = keyFor(item);
            const label = labelForPeriod(item, period, true);
            const detail = `${label}: ${formatCurrency(item.sales)} · ${number.format(item.orders || 0)} ${t("paid orders")}`;
            return (
              <div className="commerce-bar-column" key={key}>
                <button type="button" className="commerce-bar-track" title={detail} aria-label={detail}
                  aria-pressed={key === keyFor(selected)} onClick={() => setSelectedKey(key)}>
                  <span className="commerce-bar-fill" style={{ height: `${metricValue(item) / (step * 4) * 100}%` }} />
                </button>
                <span className="commerce-bar-label" aria-hidden="true">{labelForPeriod(item, period, spansYears)}</span>
              </div>
            );
          })}
        </div>
      </div>
      <details className="commerce-chart-data" onToggle={(event) => setShowTable(event.currentTarget.open)}>
        <summary>{t("View chart data")}</summary>
        {showTable && <div className="commerce-table-wrap">
          <table className="commerce-table">
            <thead><tr><th scope="col">{t("Period")}</th><th scope="col">{t("Paid revenue")}</th><th scope="col">{t("Paid orders")}</th></tr></thead>
            <tbody>{values.map((item) => <tr key={keyFor(item)}><th scope="row">{labelForPeriod(item, period, true)}</th><td>{formatCurrency(item.sales)}</td><td>{number.format(item.orders || 0)}</td></tr>)}</tbody>
          </table>
        </div>}
      </details>
    </div>
  );
}

export function DonutChart({ title, caption, canonicalTitle = title, data = [], valueKey = "count", valueFormatter = (value) => value.toLocaleString(), emptyText, t = (value) => value }) {
  const labelForItem = (item) => t(canonicalTitle === "Customer acquisition" && item.key === "other"
    ? "Other recorded signup source"
    : item.label || item.branch || item.source);
  const values = data
    .map((item) => {
      const value = Math.max(0, Number(item[valueKey] || 0));
      return { ...item, value: valueKey === "revenue" ? Math.round(value * 100) / 100 : value };
    })
    .filter((item) => item.value > 0);
  const total = valueKey === "revenue"
    ? values.reduce((sum, item) => sum + Math.round(item.value * 100), 0) / 100
    : values.reduce((sum, item) => sum + item.value, 0);
  if (!total) return <EmptyAnalytics text={emptyText || `${t("No data is available yet for")} ${title.toLowerCase()}.`} />;

  let cursor = 0;
  const segments = values.map((item, index) => {
    const start = cursor;
    cursor += (item.value / total) * 100;
    return `${segmentColor(canonicalTitle, item, index)} ${start}% ${cursor}%`;
  });
  const isRevenue = valueKey === "revenue";
  const totalLabel = <><strong>{valueFormatter(total)}</strong><span>{caption}</span></>;

  return (
    <>
      {isRevenue ? <div className="commerce-donut-total">{totalLabel}</div> : null}
      <div className={`commerce-donut-layout${isRevenue ? " commerce-donut-layout--revenue" : ""}`}>
        <div className="commerce-donut" style={{ background: `conic-gradient(${segments.join(", ")})` }} role="img" aria-label={`${title}: ${values.map((item) => `${labelForItem(item)}, ${valueFormatter(item.value)}`).join("; ")}`}>
          <div className="commerce-donut-center" aria-hidden={isRevenue || undefined}>{isRevenue ? null : totalLabel}</div>
        </div>
        <div className="commerce-legend">
          {values.map((item, index) => (
            <div className="commerce-legend-item" key={item.key || item.label || index} title={`${labelForItem(item)}: ${valueFormatter(item.value)} ${caption}`}>
              <span className="commerce-legend-dot" style={{ backgroundColor: segmentColor(canonicalTitle, item, index) }} />
              <span className="commerce-legend-label">{labelForItem(item)}</span>
              <div className="commerce-legend-value">
                <strong>{valueFormatter(item.value)}</strong>
                <small>{new Intl.NumberFormat("en-PH", { style: "percent", maximumFractionDigits: 1 }).format(item.value / total)}</small>
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

export function OrderStageBreakdown({ data = [], t = (value) => value }) {
  const total = data.reduce((sum, item) => sum + Number(item.count || 0), 0);
  const widest = Math.max(1, ...data.map((item) => Number(item.count || 0)));
  if (!total) return <EmptyAnalytics text={t("No orders in this reporting scope.")} />;
  return (
    <div className="commerce-stages">
      <div className="commerce-stages-total"><strong>{number.format(total)}</strong><span>{t("orders in scope")}</span></div>
      <ul>
        {data.map((stage, index) => (
          <li key={stage.key}>
            <div><span>{t(stage.label)}</span><strong>{number.format(stage.count || 0)}</strong></div>
            <span className="commerce-stage-track" aria-hidden="true">
              <span style={{ width: `${Number(stage.count || 0) / widest * 100}%`, backgroundColor: segmentColor("Order pipeline", stage, index) }} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ProductPerformance({ products = [], t = (value) => value }) {
  const values = products.slice(0, 5);
  const maxSales = Math.max(0.01, ...values.map((item) => Number(item.sales || 0)));
  if (!values.length) return <EmptyAnalytics text={t("No paid product sales have been recorded yet.")} />;
  return (
    <div className="commerce-ranked-list">
      {values.map((item, index) => (
        <div className="commerce-ranked-row" key={`${item.product}-${index}`}>
          <span className="commerce-rank">{index + 1}</span>
          <div className="commerce-ranked-detail">
            <div className="commerce-ranked-title"><span>{item.product || t("Unnamed product")}</span><strong>{formatCurrency(item.sales)}</strong></div>
            <div className="commerce-product-track" aria-hidden="true"><div style={{ width: `${Number(item.sales || 0) / maxSales * 100}%` }} /></div>
            <small>{Number(item.unitsSold || 0).toLocaleString()} {t("units sold")}</small>
          </div>
        </div>
      ))}
    </div>
  );
}

export function BranchPerformance({ branches = [], t = (value) => value }) {
  const [openBranch, setOpenBranch] = useState('');
  if (!branches.length) return <EmptyAnalytics text={t("No branch sales have been recorded yet.")} />;
  const highestRevenue = branches.length > 1 ? Math.max(...branches.map((branch) => Number(branch.revenue || 0))) : 0;
  const totals = branches.reduce((sum, branch) => ({
    all: sum.all + Number(branch.allOrders ?? branch.orders ?? 0),
    nonCancelled: sum.nonCancelled + Number(branch.orders || 0),
    cancelled: sum.cancelled + Number(branch.cancelledOrders || 0),
    paid: sum.paid + Number(branch.paidOrders || 0),
    revenue: sum.revenue + Number(branch.revenue || 0),
  }), { all: 0, nonCancelled: 0, cancelled: 0, paid: 0, revenue: 0 });
  return (
    <div className="commerce-table-wrap">
      <table className="commerce-table">
        <thead><tr><th>{t("Branch")}</th><th>{t("All orders")}</th><th>{t("Non-cancelled orders")}</th><th>{t("Cancelled orders")}</th><th>{t("Paid orders")}</th><th>{t("Paid revenue")}</th></tr></thead>
        <tbody>
          {branches.map((branch) => (
            <FragmentBranch key={branch.branch} branch={branch} highestRevenue={highestRevenue} open={openBranch === branch.branch} onToggle={() => setOpenBranch((current) => current === branch.branch ? '' : branch.branch)} t={t} />
          ))}
        </tbody>
        <tfoot><tr className="commerce-table-total"><th scope="row">{t("Total")}</th><td>{totals.all.toLocaleString()}</td><td>{totals.nonCancelled.toLocaleString()}</td><td>{totals.cancelled.toLocaleString()}</td><td>{totals.paid.toLocaleString()}</td><td>{formatCurrency(totals.revenue)}</td></tr></tfoot>
      </table>
    </div>
  );
}

function FragmentBranch({ branch, highestRevenue, open, onToggle, t }) {
  return <>
    <tr>
      <td><button type="button" className="commerce-branch-drilldown" aria-expanded={open} aria-label={`${open ? t('Hide') : t('Show')} ${branch.branch} ${t('products in paid orders')}`} onClick={onToggle}><span>{branch.branch}</span><span className={`commerce-branch-menu-icon${open ? ' is-open' : ''}`} aria-hidden="true"><i /><i /><i /></span></button></td>
      <td>{number.format(branch.allOrders ?? branch.orders ?? 0)}</td>
      <td>{number.format(branch.orders || 0)}</td>
      <td>{number.format(branch.cancelledOrders || 0)}</td>
      <td>{number.format(branch.paidOrders || 0)}</td>
      <td><strong>{formatCurrency(branch.revenue)}</strong>
        {highestRevenue > 0 && <span className="commerce-branch-revenue-track" aria-hidden="true"><span style={{ width: `${Number(branch.revenue || 0) / highestRevenue * 100}%` }} /></span>}
      </td>
    </tr>
    {open ? <tr><td colSpan={6}><div className="commerce-branch-details"><strong>{t("Products in paid orders")}</strong>{branch.products?.length ? <><ul>{branch.products.map((item, index) => <li key={item.productId || `${item.product}-${index}`}><span>{item.product} · {Number(item.quantity || 0).toLocaleString()} {t("units")}</span><strong>{formatCurrency(item.revenue)} {t("item subtotal")}</strong></li>)}</ul><small>{t("Item subtotals can differ from paid order revenue after discounts and delivery charges.")}</small></> : <p>{t("No paid product sales recorded for this branch.")}</p>}</div></td></tr> : null}
  </>;
}

export function TechnicianPerformance({ technicians = [], t = (value) => value }) {
  const completed = technicians.filter((technician) => Number(technician.completedMonth) > 0).slice(0, 5);
  if (!completed.length) return <EmptyAnalytics text={t("No completions are recorded for these technicians this month.")} />;
  return (
    <div className="commerce-ranked-list commerce-tech-list">
      {completed.map((technician, index) => (
        <div className="commerce-tech-row" key={`${technician.name}-${index}`}>
          <span className="commerce-rank">{index + 1}</span>
          <span className="commerce-tech-name">{technician.name || t("Technician")}</span>
          <span><strong>{Number(technician.completedMonth || 0)}</strong><small> {t("completed this month")}</small></span>
        </div>
      ))}
    </div>
  );
}

export function EmptyAnalytics({ text }) {
  return <div className="commerce-empty">{text}</div>;
}
