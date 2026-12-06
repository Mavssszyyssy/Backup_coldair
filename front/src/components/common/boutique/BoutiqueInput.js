import SearchableSelect from "../SearchableSelect";
import AddressSearchSelect from "../AddressSearchSelect";
import { Eye, EyeSlash, WarningDiamond } from "@phosphor-icons/react";
import { useId, useState } from "react";
import { translateText } from "../../../utils/customerI18n";
import { sanitizePasswordInput } from "../../../domain/passwordStrength";
import { sanitizeUnsupportedTextInput } from "../../../domain/textFieldValidation";
import { PH_MOBILE_NATIONAL_INPUT_ERROR, sanitizePhoneFieldInput, sanitizePhMobileNationalInput } from "../../../utils/phMobileValidation";
import BoutiqueBox from "./BoutiqueBox";
import BoutiqueStack from "./BoutiqueStack";
import BoutiqueText from "./BoutiqueText";
import { BQ_COLORS, BQ_FONTS, BQ_GEOMETRY, BQ_SHADOWS, BQ_WEIGHTS } from "./BoutiqueTheme";

/**
 * BOUTIQUE INPUT
 * Unified field element for text, password, tel, number, and select.
 */
export default function BoutiqueInput({
  label,
  icon: Icon,
  type = "text",
  status = null, // null, 'error', 'success'
  errorMessage,
  hint,
  language = "English",
  options = [], // For select type
  searchableControl = false,
  inlineAction, // For buttons inside the field (e.g., Verify)
  children, // For block content below the field (e.g., Strength Meter)
  id,
  value,
  onChange,
  maxLength: inputMaxLength,
  fixedPrefix,
  autoComplete,
  onInputErrorChange,
  ...props
}) {
  const generatedId = useId();
  const fieldId = id || generatedId;
  const [showPassword, setShowPassword] = useState(false);
  const [blockedInputError, setBlockedInputError] = useState("");
  const isPassword = type === "password";
  const actualType = isPassword ? (showPassword ? "text" : "password") : type;
  const toggleLabel = isPassword ? translateText(showPassword ? "Hide password" : "Show password", language) : "";
  const VisibilityIcon = showPassword ? Eye : EyeSlash;

  const handleInputChange = (event) => {
    const nextValue = event.target.value;
    if (type === "tel" && fixedPrefix === "+63") {
      const nationalNumber = sanitizePhMobileNationalInput(nextValue);
      if (nationalNumber === null) {
        setBlockedInputError(translateText(PH_MOBILE_NATIONAL_INPUT_ERROR, language));
        onInputErrorChange?.(true);
        return;
      }
      setBlockedInputError("");
      onInputErrorChange?.(false);
      onChange?.({ target: { value: nationalNumber } });
      return;
    }
    if (type === "tel" && sanitizePhoneFieldInput(nextValue, value) !== nextValue) {
      setBlockedInputError(translateText("Use digits and standard phone formatting only.", language));
      return;
    }
    if (isPassword && autoComplete === "new-password" && sanitizePasswordInput(nextValue, value) !== nextValue) {
      setBlockedInputError(translateText("New passwords cannot contain spaces, emojis, or invisible characters.", language));
      return;
    }
    if (!isPassword && ["text", "email", "search", "url"].includes(type) && sanitizeUnsupportedTextInput(nextValue, value) !== nextValue) {
      setBlockedInputError(translateText("Emojis and unsupported characters are not allowed here.", language));
      return;
    }
    setBlockedInputError("");
    onChange?.(event);
  };

  const getStatusClass = () => {
    if (status === "error") return "bq-input--error";
    if (status === "success") return "bq-input--success";
    return "";
  };

  return (
    <BoutiqueStack
      gap={8}
      width="100%"
      className={`bq-input-group ${getStatusClass()}`}
      style={{ "--field-accent": BQ_COLORS.inkFaint }}
    >
      {label && (
        <label htmlFor={fieldId} className="bq-input-label">
          {label}
        </label>
      )}

      <BoutiqueBox
        className={`bq-input-field-area${Icon ? " has-field-icon" : ""}`}
        style={{
          position: "relative",
          width: "100%",
          transition: "all 0.3s ease",
        }}
      >
        {Icon && <Icon size={18} weight="bold" className="bq-input-icon" />}
        {fixedPrefix ? (
          <span
            aria-hidden="true"
            style={{ position: "absolute", left: 16, top: "50%", transform: "translateY(-50%)", zIndex: 2, color: BQ_COLORS.inkMuted, pointerEvents: "none" }}
          >
            {fixedPrefix}
          </span>
        ) : null}

        {type === "select" && searchableControl ? (
          <AddressSearchSelect
            id={fieldId}
            label={label}
            value={value}
            placeholder={props.placeholder}
            options={options}
            disabled={props.disabled}
            language={language}
            className="address-search-select--bq"
            onChange={(nextValue) => onChange?.({ target: { value: nextValue } })}
          />
        ) : type === "select" ? (
          <SearchableSelect
            id={fieldId}
            className={`bq-input-field bq-input-select ${isPassword ? "has-pass" : ""} ${inlineAction ? "has-action" : ""}`}
            value={value}
            onChange={onChange}
            {...props}
          >
            {props.placeholder && <option value="">{props.placeholder}</option>}
            {options.map((opt) => (
              <option key={opt.value || opt} value={opt.value || opt}>
                {opt.label || opt}
              </option>
            ))}
          </SearchableSelect>
        ) : (
          <input
            id={fieldId}
            type={actualType}
            value={value}
            onChange={handleInputChange}
            autoComplete={autoComplete}
            maxLength={fixedPrefix ? 32 : inputMaxLength || (isPassword ? 128 : type === "email" ? 254 : 160)}
            className={`bq-input-field ${isPassword ? "has-pass" : ""} ${inlineAction ? "has-action" : ""}`}
            style={fixedPrefix ? { paddingLeft: 60 } : undefined}
            {...props}
          />
        )}

        {/* Right-side overlays */}
        <BoutiqueBox
          direction="row"
          align="center"
          gap={8}
          className="bq-input-overlays"
          style={{
            position: "absolute",
            right: "12px",
            top: "50%",
            transform: "translateY(-50%)",
            zIndex: 10,
          }}
        >
          {isPassword && (
            <button
              type="button"
              className="bq-input-pass-toggle"
              onClick={() => setShowPassword((visible) => !visible)}
              aria-label={toggleLabel}
              aria-controls={fieldId}
              title={toggleLabel}
              disabled={props.disabled}
            >
              <VisibilityIcon size={20} weight="bold" aria-hidden="true" />
            </button>
          )}
          {inlineAction}
        </BoutiqueBox>
      </BoutiqueBox>

      {children}

      {blockedInputError ? (
        <BoutiqueText size="12px" weight={700} color={BQ_COLORS.danger} role="alert">
          {blockedInputError}
        </BoutiqueText>
      ) : null}

      {status === "error" && errorMessage && (
        <BoutiqueBox
          direction="row"
          align="center"
          gap={6}
          margin="4px 0 0"
          padding="0 0 0 4px"
          className="bq-input-error-msg bq-slide-down"
        >
          <WarningDiamond size={14} weight="bold" />
          <BoutiqueText size="12px" weight={700} color={BQ_COLORS.danger}>
            {errorMessage}
          </BoutiqueText>
        </BoutiqueBox>
      )}

      {hint && (
        <BoutiqueText
          size="11px"
          weight={600}
          color={BQ_COLORS.inkMuted}
          margin="4px 0 0"
          className="bq-input-hint"
        >
          {hint}
        </BoutiqueText>
      )}

      <style
        dangerouslySetInnerHTML={{
          __html: `
        .bq-input-group:focus-within { --field-accent: ${BQ_COLORS.brand}; }
        .bq-input-field.has-pass::-ms-reveal { display: none; }
        .bq-input-label {
          color: ${BQ_COLORS.ink}; font-family: ${BQ_FONTS.body};
          font-size: var(--app-type-label); font-weight: ${BQ_WEIGHTS.semibold};
          line-height: var(--app-leading-label);
        }
        .bq-input--error { --field-accent: ${BQ_COLORS.danger} !important; }
        .bq-input--success { --field-accent: ${BQ_COLORS.success} !important; }

        .bq-input-field {
          width: 100%;
          padding: 16px 20px;
          padding-right: 20px;
          background: ${BQ_COLORS.surfaceAlt};
          border: 1.5px solid var(--field-accent);
          border-radius: ${BQ_GEOMETRY.radiusMd};
          font-family: inherit;
          font-size: var(--app-type-body);
          color: ${BQ_COLORS.ink};
          transition: all 0.3s ease;
          outline: none;
        }

        .bq-input-field-area.has-field-icon .bq-input-field { padding-left: 48px; }

        /* Responsive Right Padding */
        .bq-input-field.has-pass { padding-right: 54px; }
        .bq-input-field.has-action { padding-right: 88px; }
        .bq-input-field.has-pass.has-action { padding-right: 120px; }

        .bq-input-field:focus { background: ${BQ_COLORS.surface}; box-shadow: ${BQ_SHADOWS.soft}; }

        .bq-input-icon {
          position: absolute; left: 16px; top: 50%; transform: translateY(-50%);
          color: var(--field-accent); z-index: 5; transition: color 0.3s ease;
        }

        .bq-input--error .bq-input-field { background: ${BQ_COLORS.surfaceAlt}; }
        .bq-input--success .bq-input-field { background: ${BQ_COLORS.surfaceAlt}; }

        .bq-input-field-area .bq-input-pass-toggle {
          appearance: none; background: transparent; border: none; cursor: pointer;
          color: ${BQ_COLORS.inkMuted}; display: flex; align-items: center; justify-content: center;
          transition: color 0.2s ease, background 0.2s ease; width: 34px; height: 34px;
          min-width: 34px; padding: 0; margin: 0; border-radius: 8px; box-shadow: none;
        }
        .bq-input-field-area .bq-input-pass-toggle:hover {
          background: ${BQ_COLORS.bg}; color: ${BQ_COLORS.brand}; filter: none; transform: none; box-shadow: none;
        }
        .bq-input-field-area .bq-input-pass-toggle:focus-visible {
          outline: 2px solid ${BQ_COLORS.brand}; outline-offset: 2px;
        }

        /* Unified status badge styles used by VerifyInput and Steps */
        .bq-verified-badge {
          color: ${BQ_COLORS.success};
          display: flex;
          align-items: center;
          animation: fadeIn 0.3s ease;
        }
      `,
        }}
      />
    </BoutiqueStack>
  );
}
