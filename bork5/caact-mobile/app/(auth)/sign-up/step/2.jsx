import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import Button from "../../../../components/ui/Button";
import Card from "../../../../components/ui/Card";
import PageHeader from "../../../../components/ui/PageHeader";
import PasswordField from "../../../../components/ui/PasswordField";
import StickyActionBar from "../../../../components/ui/StickyActionBar";
import TextField from "../../../../components/ui/TextField";
import KeyboardAwareScrollView from "../../../../components/ui/KeyboardAwareScrollView";
import { COLORS, FONT, SPACING } from "../../../../constants/theme";
import { checkAliasAvailability } from "../../../../services/api";
import { useRegistrationDraft } from "../../../../context/RegistrationDraftContext";
import { hasAllLegalConsents } from "../../../../services/legalConsent";
import { useInterfaceLanguage } from "../../../../hooks/useInterfaceLanguage";
import {
  normalizeEmail,
  validateAccountSuffix,
  validateConfirmPassword,
  PERSON_NAME_MAX_LENGTH,
  validatePersonName,
} from "../../../../utils/authValidation";
import { getPasswordIdentity, validateAccountPassword } from "../../../../utils/passwordStrength";

function defaultAliasFromEmail(email) {
  const normalized = normalizeEmail(email);
  return normalized.includes("@") ? normalized.split("@")[0].slice(0, 48) : "";
}

function validateAlias(value) {
  const alias = String(value || "");
  if (!alias) return "";
  if (!/^[a-zA-Z0-9._-]+$/.test(alias)) return "Username may only use letters, numbers, dot, underscore, and hyphen.";
  if (alias.length < 6) return "Username must be at least 6 characters.";
  if (alias.length > 30) return "Username must not exceed 30 characters.";
  return "";
}

export default function SignUpStep2() {
  const { t } = useInterfaceLanguage();
  const router = useRouter();
  const { draft, updateDraft } = useRegistrationDraft();
  const [form, setForm] = useState({
    name_first: draft.name_first, name_last: draft.name_last, suffix: draft.suffix,
    alias: draft.alias, password: draft.password, confirmPassword: draft.confirmPassword,
  });
  const [errors, setErrors] = useState({});
  const [aliasStatus, setAliasStatus] = useState(null);
  const [loading, setLoading] = useState(false);
  const normalizedEmail = useMemo(() => normalizeEmail(draft.email), [draft.email]);
  const aliasPlaceholder = useMemo(() => defaultAliasFromEmail(normalizedEmail) || "juan.dc", [normalizedEmail]);
  const finalAlias = useMemo(() => form.alias.trim() || aliasPlaceholder, [aliasPlaceholder, form.alias]);
  const passwordIdentity = getPasswordIdentity({ ...form, alias: finalAlias, email: normalizedEmail });

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    updateDraft({ [key]: value });
    setErrors((prev) => ({
      ...prev,
      [key]: "",
      ...(["alias", "name_first", "name_last"].includes(key) ? { password: "" } : {}),
    }));
    if (key === "alias") setAliasStatus(null);
  };

  const validateDetails = () => {
    const nextErrors = {};
    const firstNameError = validatePersonName(form.name_first, "First name");
    const lastNameError = validatePersonName(form.name_last, "Last name");
    const suffixError = validateAccountSuffix(form.suffix);
    const aliasError = validateAlias(form.alias);
    const confirmPasswordError = validateConfirmPassword(form.password, form.confirmPassword);
    if (firstNameError) nextErrors.name_first = t(firstNameError);
    if (lastNameError) nextErrors.name_last = t(lastNameError);
    if (suffixError) nextErrors.suffix = t(suffixError);
    if (aliasError) nextErrors.alias = t(aliasError);
    const passwordError = validateAccountPassword(form.password, passwordIdentity);
    if (passwordError) nextErrors.password = t(passwordError);
    if (confirmPasswordError) nextErrors.confirmPassword = t(confirmPasswordError);
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const checkAlias = async () => {
    const aliasError = validateAlias(form.alias);
    if (aliasError) {
      setErrors((prev) => ({ ...prev, alias: t(aliasError) }));
      setAliasStatus(null);
      return false;
    }
    if (!finalAlias || finalAlias.length < 2) return true;
    setAliasStatus("checking");
    try {
      const result = await checkAliasAvailability(finalAlias);
      if (!result.success) {
        setAliasStatus(null);
        return true;
      }
      setAliasStatus(result.available ? "available" : "taken");
      if (!result.available) {
        setErrors((prev) => ({ ...prev, alias: t("This username is already taken. Please choose another.") }));
        return false;
      }
      return true;
    } catch {
      setAliasStatus(null);
      return true;
    }
  };

  const handleContinue = async () => {
    if (!hasAllLegalConsents(draft.legalConsent) || !draft.emailVerified || !draft.registrationVerificationToken) {
      router.replace("/sign-up/step/0");
      return;
    }
    if (!validateDetails()) return;
    setLoading(true);
    try {
      if (!(await checkAlias())) return;
      updateDraft({ ...form, alias: finalAlias });
      router.push("/sign-up/step/3");
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <KeyboardAwareScrollView contentContainerStyle={{ padding: SPACING.md }}>
        <PageHeader title={t("Create Account")} subtitle={t("Step 3 of 4: Account and security")} color={COLORS.primary} onBack={() => router.back()} />

        <Card>
          <Text style={{ color: COLORS.textSecondary, fontSize: FONT.sm, marginBottom: SPACING.sm }}>{t("Verified email:")} {normalizedEmail}</Text>
          <TextField label={t("First Name")} value={form.name_first} maxLength={PERSON_NAME_MAX_LENGTH} helperText={`${form.name_first?.length || 0}/${PERSON_NAME_MAX_LENGTH}`} onChangeText={(value) => updateField("name_first", value)} placeholder={t("First name")} error={errors.name_first} />
          <TextField label={t("Last Name")} value={form.name_last} maxLength={PERSON_NAME_MAX_LENGTH} helperText={`${form.name_last?.length || 0}/${PERSON_NAME_MAX_LENGTH}`} onChangeText={(value) => updateField("name_last", value)} placeholder={t("Last name")} error={errors.name_last} />
          <TextField label={t("Suffix (optional)")} value={form.suffix} maxLength={12} helperText={`${form.suffix?.length || 0}/12`} onChangeText={(value) => updateField("suffix", value)} placeholder="Jr., Sr., III, etc." error={errors.suffix} />
          <TextField maxLength={30} label={t("Username")} value={form.alias} onChangeText={(value) => updateField("alias", value)} onBlur={checkAlias} placeholder={aliasPlaceholder} error={errors.alias} autoCapitalize="none" />
          {aliasStatus === "checking" ? <Text style={{ color: COLORS.textSecondary, fontSize: FONT.sm }}>{t("Checking username...")}</Text> : null}
          {aliasStatus === "available" ? <Text style={{ color: COLORS.success, fontSize: FONT.sm }}>{t("Username available")}</Text> : null}
        </Card>

        <Card>
          <PasswordField label={t("Password")} value={form.password} enforcePolicy onChangeText={(value) => updateField("password", value)}
            error={errors.password} passwordIdentity={passwordIdentity} translate={t} showRequirements />
          <PasswordField label={t("Confirm Password")} value={form.confirmPassword} enforcePolicy onChangeText={(value) => updateField("confirmPassword", value)} error={errors.confirmPassword} />
        </Card>
      </KeyboardAwareScrollView>

      <StickyActionBar>
        <Button title={t(loading ? "Checking account..." : "Continue to delivery address")} onPress={handleContinue} variant="primary" loading={loading} disabled={loading || aliasStatus === "checking"} />
      </StickyActionBar>
    </SafeAreaView>
  );
}
