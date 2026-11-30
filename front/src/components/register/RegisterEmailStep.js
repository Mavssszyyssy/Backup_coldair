import {
  ArrowLeft,
  ArrowRight,
  EnvelopeSimple,
  ShieldCheck,
  Spinner,
} from "@phosphor-icons/react";
import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../../config/api";
import {
  EMAIL_FORMAT_MESSAGE,
  isValidEmailFormat,
  validateEmailForSubmission,
} from "../../domain/emailPolicy";
import BoutiqueBox from "../common/boutique/BoutiqueBox";
import BoutiqueButton from "../common/boutique/BoutiqueButton";
import BoutiqueInput from "../common/boutique/BoutiqueInput";
import BoutiqueStack from "../common/boutique/BoutiqueStack";
import BoutiqueText from "../common/boutique/BoutiqueText";
import { BQ_COLORS } from "../common/boutique/BoutiqueTheme";
import { translateText } from "../../utils/customerI18n";

export default function RegisterEmailStep({
  currentLanguage = "English",
  formData,
  errors: externalErrors,
  onFieldChange,
  detectedRole,
  detectedRoleLabel,
  onNext,
  onBack,
}) {
  const t = (value) => translateText(value, currentLanguage);
  const [loading, setLoading] = useState(false);
  const [destinationError, setDestinationError] = useState("");
  const [otpError, setOtpError] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpResent, setOtpResent] = useState(false);
  const channel = "email";

  const verified = Boolean(formData.emailVerified);
  const destination = String(formData.email || "").trim().toLowerCase();
  const destinationIsValid = isValidEmailFormat(destination);
  const visibleError = externalErrors?.email || destinationError;

  const resetOtp = () => {
    setOtpSent(false);
    setOtpResent(false);
    setOtpCode("");
    setOtpError("");
  };

  const changeDestination = (field, value) => {
    onFieldChange(field, value);
    onFieldChange("emailVerified", false);
    onFieldChange("registrationVerificationToken", "");
    setDestinationError("");
    resetOtp();
  };

  const sendCode = async () => {
    if (!destinationIsValid) {
      setDestinationError(EMAIL_FORMAT_MESSAGE);
      return;
    }

    setLoading(true);
    setDestinationError("");
    setOtpError("");
    try {
      const emailPolicyError = await validateEmailForSubmission(destination);
      if (emailPolicyError) {
        setDestinationError(emailPolicyError);
        return;
      }
      await apiRequest("/auth/request-otp", {
        method: "POST",
        body: JSON.stringify({
          action: "register_email",
          channel,
          email: destination,
          phone: "",
        }),
      });
      setOtpResent(otpSent);
      setOtpSent(true);
      setOtpCode("");
    } catch (error) {
      const message = error?.message || "Unable to send the verification code.";
      if (otpSent) setOtpError(message);
      else setDestinationError(message);
    } finally {
      setLoading(false);
    }
  };

  const verifyCode = useCallback(async () => {
    if (!/^\d{6}$/.test(otpCode)) {
      setOtpError("Enter the 6-digit verification code.");
      return;
    }
    setLoading(true);
    setOtpError("");
    try {
      const result = await apiRequest("/auth/verify-otp", {
        method: "POST",
        body: JSON.stringify({
          action: "register_email",
          channel,
          email: destination,
          phone: "",
          code: otpCode,
        }),
      });
      onFieldChange("verificationChannel", "email");
      onFieldChange("emailVerified", true);
      onFieldChange("registrationVerificationToken", result.registrationVerificationToken || "");
      setOtpSent(false);
      setOtpCode("");
    } catch (error) {
      setOtpError(error?.message || "The code is invalid or has expired.");
      setOtpCode("");
    } finally {
      setLoading(false);
    }
  }, [channel, destination, onFieldChange, otpCode]);

  useEffect(() => {
    if (otpCode.length === 6 && otpSent && !loading && !verified) verifyCode();
  }, [otpCode, otpSent, loading, verified, verifyCode]);

  return (
    <BoutiqueStack gap={24} className="bq-reg-step bq-fade-in" height="100%">
      <BoutiqueBox className="bq-reg-header">
        <BoutiqueText variant="h2">{t("Verify your email")}</BoutiqueText>
        <BoutiqueText variant="body" color={BQ_COLORS.inkMuted} margin="8px 0 0">
          {t("We’ll email you a verification code to confirm your account.")}
        </BoutiqueText>
      </BoutiqueBox>

      <BoutiqueInput maxLength={254} label={t("Email Address")} icon={EnvelopeSimple} type="email" placeholder="you@example.com" value={formData.email} onChange={(event) => changeDestination("email", event.target.value)} disabled={otpSent || loading || verified} status={verified ? "success" : visibleError ? "error" : null} errorMessage={t(visibleError)} required />

      {otpSent && !verified ? (
        <BoutiqueStack gap={20} padding={24} background="#f8fafc" style={{ borderRadius: 20, border: "1px solid #e2e8f0" }}>
          <BoutiqueText variant="caption" color={BQ_COLORS.inkMuted}>{t("Enter the 6-digit code sent to")} <strong>{destination}</strong>.</BoutiqueText>
          {otpResent && <BoutiqueText role="status">{t("A new verification code was sent. Check the latest email.")}</BoutiqueText>}
          <BoutiqueInput autoComplete="one-time-code" inputMode="numeric" label={t("Verification Code")} icon={ShieldCheck} placeholder="000000" maxLength="6" value={otpCode} onChange={(event) => { setOtpCode(event.target.value.replace(/\D/g, "").slice(0, 6)); setOtpError(""); }} status={otpError ? "error" : null} errorMessage={t(otpError)} style={{ letterSpacing: "0.5em", textAlign: "center", fontWeight: 800, fontSize: 18, fontFamily: "monospace" }} />
          <BoutiqueBox direction="row" justify="center" gap={16}><button type="button" className="bq-otp-reset" onClick={resetOtp}>{t("Change email")}</button><button type="button" className="bq-otp-reset" onClick={sendCode} disabled={loading}>{t("Resend code")}</button></BoutiqueBox>
        </BoutiqueStack>
      ) : null}

      {verified ? <BoutiqueBox padding={16} background="#ecfdf5" style={{ borderRadius: 12 }}><BoutiqueText color={BQ_COLORS.success} weight={800}>{t("Email verified")}</BoutiqueText></BoutiqueBox> : null}
      {detectedRole !== "customer" ? <BoutiqueBox padding="12px 20px" background="#f1f5f9" style={{ borderRadius: 12 }}><BoutiqueText size="14px">{t("Role detected:")} <strong>{t(detectedRoleLabel)}</strong></BoutiqueText></BoutiqueBox> : null}

      <BoutiqueBox direction="row" align="center" justify="space-between" margin="auto 0 0"><BoutiqueButton variant="ghost" onClick={onBack} disabled={loading}><ArrowLeft size={18} weight="bold" /> {t("Back")}</BoutiqueButton><BoutiqueButton onClick={verified ? onNext : otpSent ? verifyCode : sendCode} disabled={loading || (otpSent && otpCode.length !== 6)}>{loading ? <Spinner className="bq-spin" size={18} /> : verified ? <>{t("Continue")} <ArrowRight size={18} weight="bold" /></> : otpSent ? t("Verify code") : t("Send email code")}</BoutiqueButton></BoutiqueBox>

      <style dangerouslySetInnerHTML={{ __html: `.bq-reg-inline-btn{padding:8px 16px;background:#e2e8f0;color:${BQ_COLORS.ink};border:0;border-radius:50px;font-size:11px;font-weight:800;cursor:pointer;text-transform:uppercase}.bq-reg-inline-btn.selected{background:${BQ_COLORS.brand};color:#fff}.bq-reg-inline-btn:disabled,.bq-otp-reset:disabled{opacity:.5;cursor:not-allowed}.bq-otp-reset{min-height:42px;padding:9px 16px;background:${BQ_COLORS.surface};border:1px solid #d4d4d8;border-radius:999px;font:inherit;font-size:12px;font-weight:800;cursor:pointer;color:${BQ_COLORS.ink};transition:background .18s ease,border-color .18s ease,transform .18s ease}.bq-otp-reset:hover:not(:disabled){background:${BQ_COLORS.bgAlt};border-color:${BQ_COLORS.ink};transform:translateY(-1px)}.bq-otp-reset:focus-visible{outline:3px solid rgba(37,99,235,.22);outline-offset:2px}.bq-spin{animation:bq-spin 1s linear infinite}@keyframes bq-spin{to{transform:rotate(360deg)}}` }} />
    </BoutiqueStack>
  );
}
