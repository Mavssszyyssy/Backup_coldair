import LoadingSkeleton from "../common/LoadingSkeleton";
import {
  CheckCircle,
  Clock,
  MapPin,
  Receipt,
  ShoppingBag,
  WarningDiamond,
} from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { useUser } from "../../context/UserContext";
import { translateText } from "../../utils/customerI18n";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { apiRequest } from "../../config/api";
import { paymentOutcome } from "../../domain/checkout/paymentOutcome";
import { openOnlineCheckout } from "../../domain/checkout/openOnlineCheckout";
import { paymentMethodLabel } from "../../domain/paymentMethodLabel";
import BoutiqueBox from "../common/boutique/BoutiqueBox";
import BoutiqueButton from "../common/boutique/BoutiqueButton";
import BoutiqueCard from "../common/boutique/BoutiqueCard";
import BoutiqueFooter from "../common/boutique/BoutiqueFooter";
import BoutiqueGrid from "../common/boutique/BoutiqueGrid";
import BoutiqueHeader from "../common/boutique/BoutiqueHeader";
import BoutiqueScreen from "../common/boutique/BoutiqueScreen";
import BoutiqueStack from "../common/boutique/BoutiqueStack";
import BoutiqueText from "../common/boutique/BoutiqueText";
import { BQ_COLORS, BQ_GEOMETRY, BQ_SHADOWS } from "../common/boutique/BoutiqueTheme";

const normalizeOrder = (order = {}) => ({
  id: String(order.id || order._id || order.orderCode || ""),
  orderCode: String(order.orderCode || order.id || ""),
  createdAt: String(order.createdAt || order.date || ""),
  total: Number(order.totalAmount || order.total || 0),
  subtotalAmount: Number(order.subtotalAmount || order.receipt?.subtotalAmount || 0),
  vatAmount: Number(order.vatAmount || order.receipt?.vatAmount || 0),
  shippingFee: Number(order.shippingFee || order.receipt?.shippingFee || 0),
  discountAmount: Number(order.discountAmount || order.receipt?.discountAmount || 0),
  workflowStatus: String(order.workflowStatus || order.status || "to_pay"),
  workflowLabel: String(order.workflowLabel || order.status || "Processing"),
  paymentMethod: String(order.paymentMethod || ""),
  paymentStatus: String(order.paymentStatus || ""),
  paymentProvider: String(order.paymentProvider || ""),
  paymentCheckoutState: order.paymentCheckoutState || "",
  paymongo: order.paymongo || {},
  xendit: order.xendit || {},
  paymentRetryCount: Number(order.paymentRetryCount ?? order.paymongo?.retryAttempts ?? order.xendit?.retryAttempts ?? 0),
  receipt: order.receipt || {},
  receiptAvailable: Boolean(order.receiptAvailable),
  address: order.address || {},
  items: (Array.isArray(order.items) ? order.items : []).map((it) => ({
                    ...it,
                    price: Number(it.price || 0),
                    horsepower: Number(it.horsepower || String(it.specs || "").match(/(\d+(?:\.\d+)?)/)?.[1] || 0),
  })),
});

function OrderConfirmation() {
  const { currentLanguage } = useUser();
  const t = (value) => translateText(value, currentLanguage);
  const { orderId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const paymentInFlight = useRef(false);
  const paymentReturnState = searchParams.get("payment");

  useEffect(() => {
    let active = true;
    let request = 0;
    const fetchOrder = async () => {
      const currentRequest = ++request;
      setLoading(true);
      setError("");
      try {
        const response = await apiRequest(`/orders/me/${orderId}`, { fresh: true });
        if (response.order) {
          let nextOrder = normalizeOrder(response.order);
          if (
            ["paymongo", "xendit"].includes(String(nextOrder.paymentProvider || "").toLowerCase()) &&
            nextOrder.paymentStatus !== "paid"
          ) {
            const verifyRoute = String(nextOrder.paymentProvider || "").toLowerCase() === "xendit"
              ? "payment"
              : "paymongo";
            const verifyResponse = await apiRequest(`/orders/${nextOrder.id}/${verifyRoute}/verify`, {
              method: "POST",
            });
            if (!verifyResponse.order) throw new Error("Missing verification result");
            nextOrder = normalizeOrder(verifyResponse.order);
          }
          if (active && request === currentRequest) setOrder(nextOrder);
        } else {
          throw new Error("Order not found");
        }
      } catch (err) {
        if (active && request === currentRequest) setError("Unable to confirm payment. Check the status again before attempting another payment.");
      } finally {
        if (active && request === currentRequest) setLoading(false);
      }
    };

    fetchOrder();
    // Recheck when the provider's Back navigation restores a cached page.
    window.addEventListener("pageshow", fetchOrder);
    window.addEventListener("focus", fetchOrder);
    return () => {
      active = false;
      window.removeEventListener("pageshow", fetchOrder);
      window.removeEventListener("focus", fetchOrder);
    };
  }, [orderId, paymentReturnState, refresh]);

  const providerPayment = String(order?.paymentProvider || "").toLowerCase() === "xendit" ? order?.xendit : order?.paymongo;
  const expiresAt = Date.parse(providerPayment?.checkoutExpiresAt || providerPayment?.expiresAt);
  useEffect(() => {
    const delay = expiresAt - Date.now();
    if (order?.workflowStatus !== "to_pay" || !["pending", "failed", "cancelled"].includes(order.paymentStatus) || !Number.isFinite(delay) || delay <= 0) return undefined;
    const timer = window.setTimeout(() => setRefresh((value) => value + 1), delay);
    return () => window.clearTimeout(timer);
  }, [expiresAt, order?.paymentStatus, order?.workflowStatus]);

  const outcome = paymentOutcome(order, paymentReturnState);
  const normalizedPaymentStatus = String(order?.paymentStatus || "").toLowerCase();
  const isCashOnDelivery = String(order?.paymentMethod || "").toLowerCase() === "cod";
  const paymentStatusLabel = isCashOnDelivery && normalizedPaymentStatus !== "paid" ? "To be paid on delivery" : (order?.receipt?.paymentStatus || order?.paymentStatus || "pending");
  const paymentNeedsAction =
    ["paymongo", "xendit"].includes(String(order?.paymentProvider || "").toLowerCase()) && normalizedPaymentStatus !== "paid";
  const checkoutBlocked = providerPayment?.retryInProgress || ["processing", "expiring"].includes(order?.paymentCheckoutState);
  const isGcash = String(order?.paymentMethod || "").toLowerCase() === "gcash";
  const canRetryPayment =
    order && paymentNeedsAction && !checkoutBlocked && order.workflowStatus === "to_pay" &&
    ["pending", "failed", "cancelled", "expired"].includes(normalizedPaymentStatus);
  const paymentRetryLimitReached =
    canRetryPayment && isGcash && Number(order?.paymentRetryCount || 0) >= 3 &&
    !(normalizedPaymentStatus === "pending" && providerPayment?.checkoutUrl);

  const handlePayNow = async () => {
    if (!order?.id || !canRetryPayment || paymentRetryLimitReached || paymentInFlight.current) return;
    paymentInFlight.current = true;
    setPaying(true);
    try {
      const response = await apiRequest(`/orders/${order.id}/payment/checkout`, {
        method: "POST",
      });
      const paymentUrl =
        response.payment?.checkoutUrl ||
        response.order?.paymentUrl ||
        response.order?.paymongo?.checkoutUrl ||
        response.order?.xendit?.checkoutUrl ||
        "";
      if (!paymentUrl) throw new Error(t("A secure payment link was not returned."));
      openOnlineCheckout(paymentUrl, order.id);
    } catch (err) {
      alert(t(err?.message || "Unable to open secure payment."));
      setRefresh((value) => value + 1);
    } finally {
      paymentInFlight.current = false;
      setPaying(false);
    }
  };

  if (loading) {
    return (
      <BoutiqueScreen withHeader={false} background={BQ_COLORS.bg}>
        <main className="loading-screen"><LoadingSkeleton label={t("Fetching your order details...")} variant="detail" count={2} /></main>
      </BoutiqueScreen>
    );
  }

  if (error || !order) {
    return (
      <BoutiqueScreen withHeader={false} background={BQ_COLORS.bg}>
        <BoutiqueBox tag="main" flex={1} align="center" justify="center" padding={60}>
          <BoutiqueStack gap={24} align="center">
            <WarningDiamond size={64} weight="bold" color={BQ_COLORS.danger} />
            <BoutiqueText variant="h2">
              {t(error || "Something went wrong")}
            </BoutiqueText>
            <BoutiqueButton
              onClick={() => setRefresh((value) => value + 1)}
            >
              {t("Check payment status")}
            </BoutiqueButton>
            <BoutiqueButton
              onClick={() => navigate("/shop")}
              style={{ width: "auto" }}
            >
              {t("Back to Shop")}
            </BoutiqueButton>
          </BoutiqueStack>
        </BoutiqueBox>
      </BoutiqueScreen>
    );
  }

  return (
    <BoutiqueScreen withHeader={false} background={BQ_COLORS.bg}>
      <BoutiqueHeader
        headingLevel={2}
        title={t("Order payment")}
        leftAction="back"
        onLeftAction={() => navigate("/shop")}
      />

      <BoutiqueBox
        tag="main"
        direction="column"
        flex={1}
        width="100%"
        padding={BQ_GEOMETRY.pagePadding}
        style={{ maxWidth: "800px", margin: "0 auto" }}
      >
        <BoutiqueStack gap={18}>
          <BoutiqueCard padding="clamp(18px, 4vw, 32px)" align="center">
            <BoutiqueBox
              width={80}
              height={80}
              background={outcome.kind === "failed" ? "#fef2f2" : outcome.kind === "paid" ? "#ecfdf5" : "#eff6ff"}
              color={outcome.kind === "failed" ? "#dc2626" : outcome.kind === "paid" ? "#10b981" : BQ_COLORS.brand}
              align="center"
              justify="center"
              margin="0 0 24px"
              style={{ borderRadius: "50%", boxShadow: BQ_SHADOWS.soft }}
            >
              {outcome.kind === "failed" ? <WarningDiamond size={48} weight="fill" /> : outcome.kind === "pending" ? <Clock size={48} weight="bold" /> : <CheckCircle size={48} weight="fill" />}
            </BoutiqueBox>
            <BoutiqueText variant="h1" align="center">
              {t(outcome.title)}
            </BoutiqueText>
            <BoutiqueText align="center" color={BQ_COLORS.inkMuted} margin="12px 0 0">
              {t(outcome.body)}
            </BoutiqueText>
            <BoutiqueBox
              margin="12px 0 0"
              padding="6px 16px"
              background={BQ_COLORS.bg}
              style={{ borderRadius: "12px" }}
            >
              <BoutiqueText
                weight={800}
                size="14px"
                color={BQ_COLORS.inkMuted}
                style={{ letterSpacing: "0.05em" }}
              >
                {t("ORDER")} #{order.orderCode}
              </BoutiqueText>
            </BoutiqueBox>

            {["paymongo", "xendit"].includes(String(order.paymentProvider || "").toLowerCase()) ? (
              <BoutiqueBox
                margin="16px 0 0"
                padding="14px 18px"
                width="100%"
                background={order.paymentStatus === "paid" ? "#ecfdf5" : "#fff7ed"}
                style={{
                  borderRadius: "16px",
                  border: `1px solid ${order.paymentStatus === "paid" ? "#bbf7d0" : "#fed7aa"}`,
                }}
              >
                <BoutiqueText weight={800} color={order.paymentStatus === "paid" ? "#047857" : "#9a3412"}>
                  {t("Payment")}: {t(order.paymentStatus || "pending").toUpperCase()}
                </BoutiqueText>
                {order.paymentCheckoutState === "expiring" ? (
                  <BoutiqueText size="13px" color={BQ_COLORS.inkMuted} margin="6px 0 0">
                    {t("The previous payment link is closing. Check the payment status before trying again.")}
                  </BoutiqueText>
                ) : order.paymentCheckoutState === "processing" ? (
                  <BoutiqueText size="13px" color={BQ_COLORS.inkMuted} margin="6px 0 0">
                    {t("A payment is still processing. Refresh the order and wait for its result before retrying.")}
                  </BoutiqueText>
                ) : paymentRetryLimitReached ? (
                  <BoutiqueText size="13px" color={BQ_COLORS.danger} margin="6px 0 0">
                    {t("Maximum payment attempts reached. You can no longer retry payment for this order.")}
                  </BoutiqueText>
                ) : canRetryPayment ? (
                  <BoutiqueText size="13px" color={BQ_COLORS.inkMuted} margin="6px 0 0">
                    {t("Complete payment so our team can prepare your order.")}
                  </BoutiqueText>
                ) : null}
              </BoutiqueBox>
            ) : null}

            <BoutiqueBox
              margin="32px 0 0"
              padding="16px 24px"
              width="100%"
              background={BQ_COLORS.bgAlt}
              style={{
                borderRadius: "16px",
                border: `1px solid ${BQ_COLORS.border}`,
              }}
            >
              <BoutiqueBox
                direction="row"
                align="center"
                justify="space-between"
              >
                <BoutiqueText variant="label" color={BQ_COLORS.inkMuted}>
                  {t("Current Status")}
                </BoutiqueText>
                <BoutiqueText weight={800} color={BQ_COLORS.accent}>
                  {t(
                    order.workflowLabel ||
                    order.workflowStatus ||
                    "Processing"
                  ).toUpperCase()}
                </BoutiqueText>
              </BoutiqueBox>
            </BoutiqueBox>
          </BoutiqueCard>

          <BoutiqueGrid columns="1fr 1fr" gap={24}>
            <BoutiqueCard padding={32}>
              <BoutiqueBox
                direction="row"
                align="center"
                gap={12}
                margin="0 0 20px"
              >
                <Receipt size={20} weight="fill" color={BQ_COLORS.accent} />
                <BoutiqueText variant="h3">{t("Summary")}</BoutiqueText>
              </BoutiqueBox>
              <BoutiqueStack gap={16}>
                {order.items.map((item, idx) => (
                  <BoutiqueBox
                    key={idx}
                    direction="row"
                    justify="space-between"
                    align="baseline"
                  >
                    <BoutiqueText
                      size="14px"
                      weight={600}
                      style={{ opacity: 0.8 }}
                    >
                      <span>
                        {item.name}
                        <span style={{ display: "block", fontSize: "12px", color: BQ_COLORS.inkMuted }}>
                          {t("Horsepower")}: {item.horsepower > 0 ? `${item.horsepower} HP` : t("Not specified")}
                        </span>
                      </span>{" "}
                      <BoutiqueText
                        tag="span"
                        size="12px"
                        color={BQ_COLORS.inkFaint}
                      >
                        x{item.quantity}
                      </BoutiqueText>
                    </BoutiqueText>
                    <BoutiqueText size="14px" weight={700}>
                      ₱{item.price.toLocaleString()}
                    </BoutiqueText>
                  </BoutiqueBox>
                ))}
                <BoutiqueBox
                  direction="row"
                  justify="space-between"
                >
                  <BoutiqueText size="14px" color={BQ_COLORS.inkMuted}>{t("Subtotal")}</BoutiqueText>
                  <BoutiqueText size="14px" weight={700}>
                    PHP {order.subtotalAmount.toLocaleString()}
                  </BoutiqueText>
                </BoutiqueBox>
                <BoutiqueBox
                  direction="row"
                  justify="space-between"
                >
                  <BoutiqueText size="14px" color={BQ_COLORS.inkMuted}>{t("VAT")}</BoutiqueText>
                  <BoutiqueText size="14px" weight={700}>
                    PHP {order.vatAmount.toLocaleString()}
                  </BoutiqueText>
                </BoutiqueBox>
                <BoutiqueBox
                  direction="row"
                  justify="space-between"
                >
                  <BoutiqueText size="14px" color={BQ_COLORS.inkMuted}>{t("Delivery")}</BoutiqueText>
                  <BoutiqueText size="14px" weight={700}>
                    PHP {order.shippingFee.toLocaleString()}
                  </BoutiqueText>
                </BoutiqueBox>
                {order.discountAmount > 0 ? (
                  <BoutiqueBox
                    direction="row"
                    justify="space-between"
                  >
                    <BoutiqueText size="14px" color={BQ_COLORS.inkMuted}>{t("Discount")}</BoutiqueText>
                    <BoutiqueText size="14px" weight={700}>
                      -PHP {order.discountAmount.toLocaleString()}
                    </BoutiqueText>
                  </BoutiqueBox>
                ) : null}
                <BoutiqueBox
                  margin="8px 0 0"
                  padding="16px 0 0"
                  style={{ borderTop: `1.5px dashed ${BQ_COLORS.border}` }}
                  direction="row"
                  justify="space-between"
                >
                  <BoutiqueText weight={800}>{t("Total Amount")}</BoutiqueText>
                  <BoutiqueText variant="h2" color={BQ_COLORS.brand}>
                    ₱{order.total.toLocaleString()}
                  </BoutiqueText>
                </BoutiqueBox>
              </BoutiqueStack>
            </BoutiqueCard>

            <BoutiqueCard padding={32}>
              <BoutiqueBox
                direction="row"
                align="center"
                gap={12}
                margin="0 0 20px"
              >
                <Receipt size={20} weight="fill" color={BQ_COLORS.accent} />
                <BoutiqueText variant="h3">{order.receiptAvailable ? t("Receipt") : t("Payment record")}</BoutiqueText>
              </BoutiqueBox>
              <BoutiqueStack gap={12}>
                <BoutiqueBox direction="row" justify="space-between">
                  <BoutiqueText size="14px" color={BQ_COLORS.inkMuted}>{t("Payment method")}</BoutiqueText>
                  <BoutiqueText size="14px" weight={700}>{t(paymentMethodLabel(order.paymentMethod))}</BoutiqueText>
                </BoutiqueBox>
                <BoutiqueBox direction="row" justify="space-between">
                  <BoutiqueText size="14px" color={BQ_COLORS.inkMuted}>{order.receiptAvailable ? t("Receipt No.") : t("Official receipt")}</BoutiqueText>
                  <BoutiqueText size="14px" weight={700}>{order.receiptAvailable ? order.receipt?.receiptNumber : t("Issued after payment confirmation")}</BoutiqueText>
                </BoutiqueBox>
                <BoutiqueBox direction="row" justify="space-between">
                  <BoutiqueText size="14px" color={BQ_COLORS.inkMuted}>{t("Payment Status")}</BoutiqueText>
                  <BoutiqueText size="14px" weight={700}>{t(paymentStatusLabel)}</BoutiqueText>
                </BoutiqueBox>
                <BoutiqueBox direction="row" justify="space-between">
                  <BoutiqueText size="14px" color={BQ_COLORS.inkMuted}>{t("Payment Ref.")}</BoutiqueText>
                  <BoutiqueText
                    size="14px"
                    weight={700}
                    style={{ minWidth: 0, maxWidth: "65%", overflowWrap: "anywhere", textAlign: "right" }}
                  >
                    {isCashOnDelivery
                      ? t("Not applicable for cash on delivery")
                      : order.receipt?.paymentReference || order.paymongo?.paymentId || order.xendit?.paymentId || order.xendit?.paymentSessionId || t("Not yet issued")}
                  </BoutiqueText>
                </BoutiqueBox>
                <BoutiqueBox direction="row" justify="space-between">
                  <BoutiqueText size="14px" color={BQ_COLORS.inkMuted}>
                    {t(normalizedPaymentStatus === "paid" ? "Amount Paid" : "Amount Due")}
                  </BoutiqueText>
                  <BoutiqueText size="14px" weight={800}>
                    PHP {Number(normalizedPaymentStatus === "paid" ? (order.receipt?.amountPaid || order.total) : order.total || 0).toLocaleString()}
                  </BoutiqueText>
                </BoutiqueBox>
              </BoutiqueStack>
            </BoutiqueCard>

            <div style={{ gridColumn: "1 / -1" }}><BoutiqueCard padding={32}>
              <BoutiqueBox
                direction="row"
                align="center"
                gap={12}
                margin="0 0 20px"
              >
                <MapPin size={20} weight="fill" color={BQ_COLORS.accent} />
                <BoutiqueText variant="h3">{t("Delivery")}</BoutiqueText>
              </BoutiqueBox>
              <BoutiqueStack gap={12}>
                <BoutiqueText weight={700}>{order.address?.name}</BoutiqueText>
                <BoutiqueText
                  size="14px"
                  color={BQ_COLORS.inkMuted}
                  style={{ lineHeight: 1.5 }}
                >
                  {[
                    order.address?.street,
                    order.address?.barangay,
                    order.address?.city,
                    order.address?.province,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </BoutiqueText>
                <BoutiqueText size="13px" weight={600} margin="4px 0 0">
                  {t("Phone")}: {order.address?.phone}
                </BoutiqueText>
              </BoutiqueStack>
            </BoutiqueCard></div>
          </BoutiqueGrid>

          <BoutiqueBox direction="row" gap={16} margin="16px 0 0" wrap="wrap">
            {paymentNeedsAction ? (
              <BoutiqueButton variant="outline" onClick={() => setRefresh((value) => value + 1)}>
                {t("Check payment status")}
              </BoutiqueButton>
            ) : null}
            {canRetryPayment && !paymentRetryLimitReached ? (
              <BoutiqueButton
                variant="primary"
                flex={1}
                onClick={handlePayNow}
                disabled={paying}
              >
                {paying ? t("Connecting...") : t("Pay Again")}
              </BoutiqueButton>
            ) : null}
            {order.receiptAvailable ? (
              <BoutiqueButton
                variant="outline"
                flex={1}
                onClick={() => navigate(`/receipt/${order.id}`)}
              >
                <Receipt size={18} weight="bold" /> {t("View Receipt")}
              </BoutiqueButton>
            ) : null}
            <BoutiqueButton
              variant="outline"
              flex={1}
              onClick={() => navigate("/my-orders")}
            >
              <Receipt size={18} weight="bold" /> {t("View My Orders")}
            </BoutiqueButton>
            <BoutiqueButton
              variant="primary"
              flex={1}
              onClick={() => navigate("/shop")}
            >
              <ShoppingBag size={18} weight="bold" /> {t("Continue Shopping")}
            </BoutiqueButton>
          </BoutiqueBox>
        </BoutiqueStack>
      </BoutiqueBox>

      <BoutiqueFooter />

      <style
        dangerouslySetInnerHTML={{
          __html: `
        .bq-spin { animation: bq-spin 1s linear infinite; }
        @keyframes bq-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }

        @media (max-width: 640px) {
          .bq-grid-primitive { grid-template-columns: 1fr !important; }
        }
      `,
        }}
      />
    </BoutiqueScreen>
  );
}

export default OrderConfirmation;
