// utils/authValidation.js

import { getPasswordIdentity, validateAccountPassword } from "./passwordStrength";
export { PASSWORD_INPUT_MAX_LENGTH, validateAccountPassword } from "./passwordStrength";

export const EMAIL_REGEX = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;
export const EMAIL_DOMAIN_NOT_ALLOWED_MESSAGE = "This email domain is not allowed. Please use a valid and supported email provider.";
export const FORMATTED_MOBILE_INPUT_MAX_LENGTH = 32;
export const PH_MOBILE_NATIONAL_INPUT_MAX_LENGTH = 10;
export const PH_MOBILE_NATIONAL_INPUT_ERROR = "Enter a valid Philippine mobile number. Use 10 digits after the fixed +63; letters are not allowed.";
export const ACCOUNT_SUFFIX_MAX_LENGTH = 12;

export function sanitizePersonNameInput(value = "") {
  return String(value || "").replace(/[^\p{L}\p{M}’'.\- ]/gu, "");
}

export function sanitizePhoneFieldInput(value = "", previousValue = "") {
  const text = String(value ?? "");
  return text.length <= FORMATTED_MOBILE_INPUT_MAX_LENGTH && /^\+?[\d ()-]*$/.test(text)
    ? text
    : String(previousValue ?? "");
}

export function toPhMobileNationalInput(value = "") {
  const text = String(value ?? "").trim();
  const digits = text.replace(/\D/g, "");
  if (/^639\d{9}$/.test(digits)) return digits.slice(2);
  if (/^09\d{9}$/.test(digits)) return digits.slice(1);
  if (/^9\d{9}$/.test(digits)) return digits;
  return text;
}

export function sanitizePhMobileNationalInput(value = "") {
  const text = String(value ?? "");
  if (!/^\+?[\d ()-]*$/.test(text)) return null;
  let digits = text.replace(/\D/g, "");
  if (text.startsWith("+")) {
    if (!digits.startsWith("63")) return null;
    digits = digits.slice(2);
  } else if (digits.startsWith("63") && digits[2] === "9") {
    digits = digits.slice(2);
  }
  if (digits.startsWith("09")) digits = digits.slice(1);
  if (digits.length > PH_MOBILE_NATIONAL_INPUT_MAX_LENGTH || (digits && !digits.startsWith("9"))) return null;
  return digits;
}

export function validateAccountSuffix(value = "") {
  const suffix = String(value ?? "").trim();
  if (!suffix) return "";
  if (suffix.length > ACCOUNT_SUFFIX_MAX_LENGTH || !/^[\p{L}\p{M}]+(?:[ .'-][\p{L}\p{M}]+)*\.?$/u.test(suffix) || /(.)\1{4,}/iu.test(suffix)) {
    return "Suffix must be 12 characters or fewer and use letters, spaces, periods, apostrophes, or hyphens.";
  }
  return "";
}

export function normalizeEmail(value = "") {
  return String(value).trim().toLowerCase();
}

export function normalizePhone(value = "") {
  return String(value).replace(/\D/g, "");
}

export function canonicalizePhMobile(value = "") {
  const text = String(value ?? "").trim();
  if (!/^\+?[\d ()-]+$/.test(text)) return text;
  const digits = normalizePhone(text);
  if (text.startsWith("+") && !/^639\d{9}$/.test(digits)) return text;
  if (/^639\d{9}$/.test(digits)) return `09${digits.slice(3)}`;
  if (/^9\d{9}$/.test(digits)) return `0${digits}`;
  return digits;
}

export function resolveDeliveryPhone(addressPhone, accountPhone) {
  const savedPhone = String(addressPhone ?? "").trim();
  if (savedPhone) return canonicalizePhMobile(savedPhone) || savedPhone;
  return validatePhone(accountPhone) ? "" : canonicalizePhMobile(accountPhone);
}

export function sanitizePhMobileInput(value = "") {
  // Preserve pasted formatting and every digit. Validate before canonicalizing
  // on submission, so an overlong number cannot silently become another number.
  return String(value ?? "");
}

// Technician fields use local format. Normalize a complete international paste
// before limiting input; never truncate an oversized paste into another number.
export function sanitizeLocalPhMobileInput(value = "", previousValue = "") {
  const text = String(value ?? "");
  const canonical = canonicalizePhMobile(text);
  if (/^09\d{9}$/.test(canonical)) return canonical;
  if (!/^[\d ()-]*$/.test(text)) return previousValue;
  const digits = normalizePhone(text);
  return digits.length <= 11 ? digits : previousValue;
}

export function validateRequired(value, fieldLabel = "This field") {
  if (!String(value || "").trim()) {
    return `${fieldLabel} is required.`;
  }
  return "";
}

export const PERSON_NAME_MAX_LENGTH = 20;
import { validateHumanText } from "./textFieldValidation";

export function validatePersonName(value, fieldLabel = "Name", { required = true, maxLength = PERSON_NAME_MAX_LENGTH } = {}) {
  const text = String(value || "").trim();

  if (!text) {
    return required ? `${fieldLabel} is required.` : "";
  }

  const words = text.toLocaleLowerCase().match(/[\p{L}\p{M}]+/gu) || [];
  if (words.some((word, index) => (
    (index >= 2 && word === words[index - 1] && word === words[index - 2]) ||
    (index >= 3 && word === words[index - 2] && words[index - 1] === words[index - 3])
  ))) return `${fieldLabel} contains repeated words.`;

  if (/[^\S ]| {2,}/u.test(text)) {
    return `${fieldLabel} may use single spaces between name parts.`;
  }

  if (/\d/.test(text)) {
    return `${fieldLabel} cannot contain numbers.`;
  }

  if (!text.split(" ").every((part) => /^[\p{L}\p{M}]+(?:[’'-][\p{L}\p{M}]+)*\.?$/u.test(part))) {
    return `${fieldLabel} can only use letters, spaces, apostrophes, periods, and hyphens.`;
  }

  if (text.length < 2) {
    return `${fieldLabel} must be at least 2 characters.`;
  }

  if (text.length > maxLength) {
    return `${fieldLabel} must be ${maxLength} characters or fewer.`;
  }

  if (/(.)\1{4,}/iu.test(text)) {
    return `${fieldLabel} contains too many repeated characters.`;
  }

  return validateHumanText(text, { max: maxLength, label: fieldLabel, kind: "person" });
}

export function validateEmail(email, activeDomains = null) {
  const normalized = normalizeEmail(email);

  if (!normalized) {
    return "Email is required.";
  }

  const local = normalized.split("@")[0] || "";
  if (
    normalized.length > 254
    || !EMAIL_REGEX.test(normalized)
    || local.length > 64
    || local.startsWith(".")
    || local.endsWith(".")
    || local.includes("..")
  ) {
    return "Enter a valid email address.";
  }

  if (Array.isArray(activeDomains)) {
    const domain = normalized.slice(normalized.lastIndexOf("@") + 1);
    const allowed = activeDomains.some((value) => String(value || "").trim().toLowerCase() === domain);
    if (!allowed) return EMAIL_DOMAIN_NOT_ALLOWED_MESSAGE;
  }

  return "";
}

export function validateRecoveryIdentifier(value = "") {
  const identifier = String(value || "").trim();
  if (!identifier) return "Email or account login ID is required.";
  if (identifier.includes("@")) return validateEmail(identifier);
  if (/^[a-z0-9][a-z0-9.-]*\.(?:com|net|org|edu|gov|ph|co|io|app|dev|info|biz)$/i.test(identifier)) {
    return "Enter a full email address with @, or use your account login ID.";
  }
  if (!/^[a-z0-9._+-]{2,64}$/i.test(identifier)) return "Account login IDs cannot contain spaces or unsupported characters.";
  return "";
}

export function validatePhone(phone) {
  const digits = canonicalizePhMobile(phone);

  if (!digits) {
    return "Phone number is required.";
  }

  if (!/^09\d{9}$/.test(digits)) {
    return "Enter a Philippine mobile number such as 09123456789 or +639123456789. Spaces and dashes are allowed.";
  }

  return "";
}

export const validatePassword = validateAccountPassword;

export function validateConfirmPassword(password, confirmPassword) {
  if (!confirmPassword) {
    return "Please confirm your password.";
  }

  if (password !== confirmPassword) {
    return "Passwords do not match.";
  }

  return "";
}

export function validateLoginForm({ email, password }) {
  const errors = {};

  const identifier = String(email || "").trim();
  const emailError = identifier.includes("@")
    ? validateEmail(identifier)
    : validateRequired(identifier, "Email or alias");
  const passwordError = validateRequired(password, "Password");

  if (emailError) errors.email = emailError;
  if (passwordError) errors.password = passwordError;

  return errors;
}

export function validateRegistrationForm({
  name_first,
  email,
  phone,
  password,
  confirmPassword,
}) {
  const errors = {};

  const firstNameError = validatePersonName(name_first, "First name");
  const emailError = validateEmail(email);
  const phoneError = validatePhone(phone);
  const passwordError = validateAccountPassword(password, getPasswordIdentity({ name_first, email }));
  const confirmPasswordError = validateConfirmPassword(
    password,
    confirmPassword,
  );

  if (firstNameError) errors.name_first = firstNameError;
  if (emailError) errors.email = emailError;
  if (phoneError) errors.phone = phoneError;
  if (passwordError) errors.password = passwordError;
  if (confirmPasswordError) errors.confirmPassword = confirmPasswordError;

  return errors;
}

export function hasValidationErrors(errors = {}) {
  return Object.keys(errors).length > 0;
}
