import { EnvelopeSimple, Phone, User, UserCircle } from "@phosphor-icons/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { apiRequest } from "../../config/api";
import useUnsavedProfileChanges from "../../hooks/useUnsavedProfileChanges";
import { translateText } from "../../utils/customerI18n";
import BoutiqueBox from "../common/boutique/BoutiqueBox";
import BoutiqueButton from "../common/boutique/BoutiqueButton";
import BoutiqueCard from "../common/boutique/BoutiqueCard";
import BoutiqueInput from "../common/boutique/BoutiqueInput";
import BoutiqueStack from "../common/boutique/BoutiqueStack";
import BoutiqueText from "../common/boutique/BoutiqueText";
import { BQ_COLORS } from "../common/boutique/BoutiqueTheme";
import {
  ACCOUNT_SUFFIX_MAX_LENGTH,
  validateAccountSuffix,
} from "../../domain/accountSuffix";
import { PERSON_NAME_MAX_LENGTH, validatePersonName } from "../../domain/personNameValidation";
import {
  validateLocalPhMobile,
} from "../../utils/phMobileValidation";

function sanitizeAccountPhone(value, previousValue = "") {
  const text = String(value ?? "").trim();
  if (!/^[+\d ()-]*$/.test(text)) return previousValue;
  const digits = text.replace(/\D/g, "");
  if (/^\+?639\d{9}$/.test(text.replace(/[\s()-]/g, ""))) {
    return `09${digits.slice(-9)}`;
  }
  if (/^9\d{9}$/.test(digits)) return `0${digits}`;
  return digits.length <= 11 ? digits : previousValue;
}

function editableProfile(user) {
  return {
    name_first: user?.name_first || "",
    name_last: user?.name_last || "",
    suffix: user?.suffix || "",
    alias: user?.alias || "",
    phone: sanitizeAccountPhone(user?.phone || "", user?.phone || ""),
    email: user?.email || "",
  };
}

function GeneralProfileSettings({ user, onUpdateProfile }) {
  const language = user?.preferences?.language;
  const t = useCallback((value) => translateText(value, language), [language]);
  const { name_first, name_last, suffix, alias, phone, email } = user || {};
  const sessionProfile = useMemo(() => editableProfile({ name_first, name_last, suffix, alias, phone, email }),
    [name_first, name_last, suffix, alias, phone, email]);
  const [savedProfile, setSavedProfile] = useState(sessionProfile);
  const [formData, setFormData] = useState(savedProfile);
  const [aliasStatus, setAliasStatus] = useState(null); // null, 'checking', 'available', 'taken'
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const dirty = Object.keys(formData).some((field) => formData[field] !== savedProfile[field]);
  useUnsavedProfileChanges(dirty, saving, t);

  useEffect(() => {
    setSavedProfile(sessionProfile);
    setFormData(sessionProfile);
    setErrors({
      name_first: sessionProfile.name_first ? validatePersonName(sessionProfile.name_first, "First name") : "",
      name_last: sessionProfile.name_last ? validatePersonName(sessionProfile.name_last, "Last name") : "",
      suffix: validateAccountSuffix(sessionProfile.suffix),
      phone: validateLocalPhMobile(sessionProfile.phone),
    });
  }, [sessionProfile]);

  const handleChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
    if (field === "alias" && aliasStatus !== null) {
      setAliasStatus(null);
    }
  };

  const handlePhoneChange = (value) => {
    handleChange("phone", sanitizeAccountPhone(value, formData.phone));
  };

  const handleAliasBlur = async () => {
    const requestedAlias = formData.alias;
    const savedAlias = String(user?.alias || "");
    if (!requestedAlias || requestedAlias === savedAlias) {
      setAliasStatus(null);
      return;
    }
    if (!/^[a-z0-9._-]{3,30}$/i.test(requestedAlias)) {
      setAliasStatus(null);
      setErrors((prev) => ({ ...prev, alias: "Username must be 3-30 letters, numbers, dots, underscores, or hyphens." }));
      return;
    }

    setAliasStatus("checking");
    try {
      const res = await apiRequest(
        `/auth/check-alias?alias=${encodeURIComponent(requestedAlias)}`,
      );
      setAliasStatus(res.available ? "available" : "taken");
    } catch (err) {
      setAliasStatus(null);
    }
  };

  const handleSave = async () => {
    setErrors({});
    const firstNameError = validatePersonName(formData.name_first, "First name");
    const lastNameError = validatePersonName(formData.name_last, "Last name");
    const suffixError = validateAccountSuffix(formData.suffix);
    const phoneError = validateLocalPhMobile(formData.phone);
    const savedAlias = String(user?.alias || "");
    const aliasChanged = formData.alias !== savedAlias;
    const aliasError = aliasChanged && !/^[a-z0-9._-]{3,30}$/i.test(formData.alias)
      ? "Username must be 3-30 letters, numbers, dots, underscores, or hyphens."
      : "";
    if (firstNameError || lastNameError || suffixError || phoneError || aliasError) {
      setErrors({
        name_first: firstNameError,
        name_last: lastNameError,
        suffix: suffixError,
        phone: phoneError,
        alias: aliasError,
      });
      return;
    }
    setSaving(true);
    try {
      if (aliasStatus === "taken") {
        setErrors({ alias: "This username is already taken." });
        setSaving(false);
        return;
      }

      const saved = await onUpdateProfile({
        name_first: formData.name_first,
        name_last: formData.name_last,
        suffix: formData.suffix.trim(),
        alias: formData.alias,
        phone: formData.phone,
      });
      const nextProfile = saved ? editableProfile({ ...formData, ...saved }) : formData;
      setSavedProfile(nextProfile);
      setFormData(nextProfile);
    } catch (err) {
      setErrors({ submit: err.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <BoutiqueCard padding={32}>
      <BoutiqueStack gap={32}>
        <BoutiqueBox direction="row" align="center" gap={12}>
          <BoutiqueBox
            width={40}
            height={40}
            background={BQ_COLORS.bg}
            align="center"
            justify="center"
            style={{ borderRadius: "12px", color: BQ_COLORS.brand }}
          >
            <UserCircle size={20} weight="bold" />
          </BoutiqueBox>
          <BoutiqueText variant="h2">{t("General Profile")}</BoutiqueText>
        </BoutiqueBox>

        <BoutiqueStack gap={24}>
          <BoutiqueBox direction="row" gap={20}>
            <BoutiqueInput
              label={t("First Name")}
              icon={User}
              value={formData.name_first}
              maxLength={PERSON_NAME_MAX_LENGTH}
              hint={`${formData.name_first?.length || 0}/${PERSON_NAME_MAX_LENGTH}`}
              onChange={(e) => handleChange("name_first", e.target.value)}
              disabled={saving}
              placeholder="Juan"
              status={errors.name_first ? "error" : null}
              errorMessage={t(errors.name_first)}
              flex={1}
            />
            <BoutiqueInput
              label={t("Last Name")}
              icon={User}
              value={formData.name_last}
              maxLength={PERSON_NAME_MAX_LENGTH}
              hint={`${formData.name_last?.length || 0}/${PERSON_NAME_MAX_LENGTH}`}
              onChange={(e) => handleChange("name_last", e.target.value)}
              disabled={saving}
              placeholder="Dela Cruz"
              status={errors.name_last ? "error" : null}
              errorMessage={t(errors.name_last)}
              flex={1}
            />
          </BoutiqueBox>

          <BoutiqueInput
            label={t("Suffix (optional)")}
            value={formData.suffix}
            maxLength={ACCOUNT_SUFFIX_MAX_LENGTH}
            hint={`${formData.suffix?.length || 0}/${ACCOUNT_SUFFIX_MAX_LENGTH}`}
            onChange={(e) => handleChange("suffix", e.target.value)}
            disabled={saving}
            placeholder={t("Jr. or III")}
            status={errors.suffix ? "error" : null}
            errorMessage={t(errors.suffix)}
          />

          <BoutiqueInput
            maxLength={30}
            label={t("Username")}
            icon={UserCircle}
            value={formData.alias}
            onChange={(e) => handleChange("alias", e.target.value)}
            disabled={saving}
            onBlur={handleAliasBlur}
            placeholder="juan.dc"
            status={aliasStatus === "taken" || errors.alias ? "error" : aliasStatus === "available" ? "success" : null}
            errorMessage={t(errors.alias || (aliasStatus === "taken" ? "This username is unavailable" : null))}
            hint={t("Use this name to sign in to your account.")}
          />

          <BoutiqueInput
            label={t("Phone Number")}
            icon={Phone}
            value={formData.phone}
            maxLength={16}
            type="tel"
            inputMode="numeric"
            onChange={(e) => handlePhoneChange(e.target.value)}
            disabled={saving}
            placeholder="09XXXXXXXXX"
            status={errors.phone ? "error" : null}
            errorMessage={t(errors.phone)}
            hint={t("Enter 11 digits starting with 09. Used for delivery and service contact; account verification codes are sent to your email.")}
          />

          <BoutiqueInput
            label={t("Email Address")}
            icon={EnvelopeSimple}
            value={formData.email}
            disabled
            hint={t("Email cannot be changed directly for security reasons.")}
            style={{
              backgroundColor: BQ_COLORS.bg,
              color: BQ_COLORS.inkMuted,
              cursor: "not-allowed",
            }}
          />

          {errors.submit && (
            <BoutiqueText color={BQ_COLORS.danger} size="14px" weight={600}>
              {errors.submit}
            </BoutiqueText>
          )}

          <BoutiqueBox margin="12px 0 0">
            <BoutiqueButton
              onClick={handleSave}
              loading={saving}
              disabled={saving || aliasStatus === "checking" || aliasStatus === "taken"}
              style={{ width: "auto", minWidth: "200px" }}
            >
              {t("Save Changes")}
            </BoutiqueButton>
          </BoutiqueBox>
        </BoutiqueStack>
      </BoutiqueStack>
    </BoutiqueCard>
  );
}

export default GeneralProfileSettings;
