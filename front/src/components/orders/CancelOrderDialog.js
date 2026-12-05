import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useUser } from "../../context/UserContext";
import { translateText } from "../../utils/customerI18n";
import "./CancelOrderDialog.css";

export default function CancelOrderDialog({ order, onClose, onConfirm }) {
  const { currentLanguage } = useUser();
  const t = (value) => translateText(value, currentLanguage);
  const dialogRef = useRef(null);
  const submitting = useRef(false);
  const titleId = useId();
  const reasonId = useId();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const paidOnline = ["paymongo", "xendit"].includes(String(order.paymentProvider || "").toLowerCase()) && order.paymentStatus === "paid";

  useEffect(() => {
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current.showModal();
    return () => {
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus?.();
    };
  }, []);

  const dismiss = () => { if (!submitting.current) onClose(); };
  const submit = async (event) => {
    event.preventDefault();
    if (submitting.current) return;
    if (!reason.trim()) { setError(t("Please tell us why you want to cancel this order.")); return; }
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      await onConfirm(order, reason.trim());
      onClose();
    } catch (err) {
      setError(err?.message || t("Unable to submit your request. Please try again."));
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  return createPortal(
    <dialog ref={dialogRef} className="cancel-order-dialog" aria-labelledby={titleId}
      onCancel={event => { event.preventDefault(); dismiss(); }}
      onClick={event => { if (event.target === dialogRef.current) dismiss(); }}>
      <form onSubmit={submit} className="cancel-order-dialog__content" aria-busy={busy}>
        <header className="cancel-order-dialog__header">
          <div><p className="cancel-order-dialog__eyebrow">{t("ORDER SUPPORT")}</p><h2 id={titleId}>{paidOnline ? t("Request cancellation") : t("Cancel this order?")}</h2></div>
          <button type="button" className="cancel-order-dialog__close" aria-label={t("Close cancellation dialog")} disabled={busy} onClick={dismiss}>×</button>
        </header>
        <p className="cancel-order-dialog__order">{t("Order")} #{order.orderCode || order.id}</p>
        <p className="cancel-order-dialog__description">{paidOnline
          ? t("Your branch team will review your cancellation and refund request. Submitting this request does not issue an automatic refund.")
          : t("You can cancel before your order is dispatched. Please share a short reason so we can assist you.")}</p>
        <label htmlFor={reasonId}>{t("Reason for cancellation")} <span aria-hidden="true">*</span></label>
        <textarea id={reasonId} value={reason} onChange={event => { setReason(event.target.value); setError(""); }}
          placeholder={t("Tell us why you’d like to cancel…")} rows={4} maxLength={500} disabled={busy}
          aria-invalid={Boolean(error)} aria-describedby={error ? reasonId + "-error" : undefined} autoFocus />
        <div className="cancel-order-dialog__count">{reason.length}/500</div>
        {error ? <p id={reasonId + "-error"} className="cancel-order-dialog__error" role="alert">{error}</p> : null}
        <footer className="cancel-order-dialog__actions">
          <button type="button" className="cancel-order-dialog__keep" disabled={busy} onClick={dismiss}>{t("Keep my order")}</button>
          <button type="submit" className="cancel-order-dialog__submit" disabled={busy}>{busy ? t("Submitting…") : paidOnline ? t("Submit request") : t("Confirm cancellation")}</button>
        </footer>
      </form>
    </dialog>, document.body,
  );
}
