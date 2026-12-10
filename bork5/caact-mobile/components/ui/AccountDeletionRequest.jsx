import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { COLORS, SPACING } from "../../constants/theme";
import { useUserContext } from "../../context/UserContext";
import Button from "./Button";
import PasswordField from "./PasswordField";
import TextField from "./TextField";

export default function AccountDeletionRequest({ t }) {
  const { token, readMyDeletionRequest, requestMyAccountDeletion } = useUserContext();
  const [request, setRequest] = useState(null);
  const [refresh, setRefresh] = useState(0);
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) return;
    let active = true;
    setError("");
    readMyDeletionRequest()
      .then((result) => { if (active) setRequest(result); })
      .catch((failure) => { if (active) setError(failure.message || "Unable to load deletion request status."); });
    return () => { active = false; };
  }, [readMyDeletionRequest, refresh, token]);

  const close = () => {
    setOpen(false);
    setPassword("");
    setConfirmText("");
    setError("");
  };
  const valid = confirmText.trim().toUpperCase() === "DELETE" && (!request?.requiresPassword || Boolean(password));
  const submit = async () => {
    if (!valid || sending) return;
    setSending(true);
    setError("");
    try {
      const result = await requestMyAccountDeletion({ password, confirmText });
      setRequest(result);
      close();
    } catch (failure) {
      setError(failure.message || "Unable to send your deletion request.");
    } finally {
      setSending(false);
    }
  };

  if (!token) return null;
  return (
    <View style={{ paddingVertical: SPACING.sm, gap: SPACING.xs }}>
      <Text style={{ color: COLORS.textSecondary }}>{t("A Superadmin reviews your request. You can use your account while it is pending.")}</Text>
      {error ? <Text accessibilityLiveRegion="polite" style={{ color: COLORS.danger }}>{t(error)}</Text> : null}
      {!request && (error ? <Button variant="secondary" title={t("Retry")} onPress={() => setRefresh((value) => value + 1)} /> : <Text>{t("Loading deletion request status…")}</Text>)}
      {request?.status === "pending" && <Text accessibilityLiveRegion="polite" style={{ color: COLORS.textPrimary }}>{t("Account deletion request pending Superadmin review.")}</Text>}
      {request?.status === "rejected" && <Text style={{ color: COLORS.textSecondary }}>{t("Your last deletion request was declined.")}</Text>}
      {request?.restriction && <Text style={{ color: COLORS.textSecondary }}>{t(request.restriction)}</Text>}
      {request && request.status !== "pending" && !request.restriction && !open && <Button variant="secondary" title={t("Request account deletion")} onPress={() => setOpen(true)} />}
      {open && <>
        <Text style={{ color: COLORS.textSecondary }}>{t("If approved, your account will be permanently removed from use.")}</Text>
        {request?.requiresPassword && <PasswordField translate={t} label={t("Current Password")} value={password} maxLength={128} onChangeText={setPassword} editable={!sending} />}
        <TextField translate={t} label={t("Type DELETE to confirm")} value={confirmText} maxLength={6} onChangeText={setConfirmText} autoCapitalize="characters" editable={!sending} />
        <Button variant="danger" title={t("Send deletion request")} onPress={submit} disabled={!valid} loading={sending} />
        <Button variant="ghost" title={t("Cancel")} onPress={close} disabled={sending} />
      </>}
    </View>
  );
}
