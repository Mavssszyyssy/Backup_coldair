import { useEffect, useState } from "react";
import { apiRequest } from "../../config/api";
import { translateText } from "../../utils/customerI18n";
import BoutiqueButton from "../common/boutique/BoutiqueButton";
import BoutiqueCard from "../common/boutique/BoutiqueCard";
import BoutiqueInput from "../common/boutique/BoutiqueInput";
import BoutiqueStack from "../common/boutique/BoutiqueStack";
import BoutiqueText from "../common/boutique/BoutiqueText";
import AccountSecurityManagement from "../security/AccountSecurityManagement";

function AccountSettings({ user, onChangePassword, onRequestAccountDeletion }) {
  const t = (value) => translateText(value, user?.preferences?.language);
  const [request, setRequest] = useState(null);
  const [refresh, setRefresh] = useState(0);
  const [open, setOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [password, setPassword] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setError("");
    apiRequest("/users/account/deletion-request", { fresh: true })
      .then((result) => { if (active) setRequest(result); })
      .catch((failure) => { if (active) setError(failure.message || "Unable to load deletion request status."); });
    return () => { active = false; };
  }, [refresh]);

  const close = () => {
    setOpen(false);
    setConfirmText("");
    setPassword("");
    setError("");
  };

  const submit = async (event) => {
    event.preventDefault();
    if (sending) return;
    setSending(true);
    setError("");
    try {
      const result = await onRequestAccountDeletion({ confirmText, password });
      setRequest(result);
      close();
    } catch (failure) {
      setError(failure.message || "Unable to send your deletion request.");
    } finally {
      setSending(false);
    }
  };

  return (
    <BoutiqueCard padding={32}>
      <BoutiqueStack gap={32}>
        <AccountSecurityManagement user={user} onChangePassword={onChangePassword} />
        <section aria-labelledby="account-deletion-heading">
          <BoutiqueStack gap={12}>
            <BoutiqueText id="account-deletion-heading" variant="h2">{t("Account deletion")}</BoutiqueText>
            <BoutiqueText>{t("A Superadmin reviews your request. You can use your account while it is pending.")}</BoutiqueText>
            {error && <p role="alert">{t(error)}</p>}
            {!request && (error
              ? <BoutiqueButton type="button" variant="outline" onClick={() => setRefresh((value) => value + 1)}>{t("Retry")}</BoutiqueButton>
              : <p role="status">{t("Loading deletion request status…")}</p>)}
            {request?.status === "pending" && <p role="status">{t("Account deletion request pending Superadmin review.")}</p>}
            {request?.status === "rejected" && <p role="status">{t("Your last deletion request was declined.")}</p>}
            {request?.restriction && <p>{t(request.restriction)}</p>}
            {request && request.status !== "pending" && !request.restriction && !open && (
              <BoutiqueButton type="button" variant="outline" onClick={() => setOpen(true)}>{t("Request account deletion")}</BoutiqueButton>
            )}
            {open && (
              <form onSubmit={submit}>
                <BoutiqueStack gap={14}>
                  <BoutiqueText>{t("If approved, your account will be permanently removed from use.")}</BoutiqueText>
                  {request?.requiresPassword && <BoutiqueInput type="password" autoComplete="current-password" label={t("Current Password")} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} disabled={sending} required />}
                  <BoutiqueInput label={t("Type DELETE to confirm")} maxLength={6} value={confirmText} onChange={(event) => setConfirmText(event.target.value)} disabled={sending} required />
                  <BoutiqueButton type="submit" variant="cancel" loading={sending} disabled={confirmText.trim().toUpperCase() !== "DELETE" || (request?.requiresPassword && !password)}>{t("Send deletion request")}</BoutiqueButton>
                  <BoutiqueButton type="button" variant="outline" disabled={sending} onClick={close}>{t("Cancel")}</BoutiqueButton>
                </BoutiqueStack>
              </form>
            )}
          </BoutiqueStack>
        </section>
      </BoutiqueStack>
    </BoutiqueCard>
  );
}

export default AccountSettings;
