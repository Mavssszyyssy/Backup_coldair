// utils/authValidation.js

import zxcvbn from "zxcvbn";

export const EMAIL_REGEX = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;
export const EMAIL_DOMAIN_NOT_ALLOWED_MESSAGE = "This email domain is not allowed. Please use a valid and supported email provider.";
export const PASSWORD_MAX_LENGTH = 25;
export const PASSWORD_INPUT_MAX_LENGTH = 128;
export const FORMATTED_MOBILE_INPUT_MAX_LENGTH = 32;
export const ACCOUNT_SUFFIX_MAX_LENGTH = 12;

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
  if (!/^\+?[\d\s()-]+$/.test(text)) return text;
  const digits = normalizePhone(text);
  if (text.startsWith("+") && !/^639\d{9}$/.test(digits)) return text;
  if (/^639\d{9}$/.test(digits)) return `09${digits.slice(3)}`;
  if (/^9\d{9}$/.test(digits)) return `0${digits}`;
  return digits;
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
  if (!/^[\d\s()-]*$/.test(text)) return previousValue;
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

  if (/\d/.test(text)) {
    return `${fieldLabel} cannot contain numbers.`;
  }

  if (!text.split(/\s+/u).every((part) => /^[\p{L}\p{M}]+(?:[’'-][\p{L}\p{M}]+)*\.?$/u.test(part))) {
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

  const words = text.toLocaleLowerCase().match(/[\p{L}\p{M}]+/gu) || [];
  if (words.some((word, index) => (
    (index >= 2 && word === words[index - 1] && word === words[index - 2]) ||
    (index >= 3 && word === words[index - 2] && words[index - 1] === words[index - 3])
  ))) return `${fieldLabel} contains repeated words.`;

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

export function validatePassword(password) {
  if (!password) {
    return "Password is required.";
  }

  if (String(password).length < 8) {
    return "Password must be at least 8 characters.";
  }

  if (String(password).length > PASSWORD_MAX_LENGTH) {
    return `Password must not exceed ${PASSWORD_MAX_LENGTH} characters.`;
  }

  return "";
}

export function validateConfirmPassword(password, confirmPassword) {
  if (!confirmPassword) {
    return "Please confirm your password.";
  }

  if (password !== confirmPassword) {
    return "Passwords do not match.";
  }

  return "";
}

// Account password changes use the backend's stronger policy, unlike sign-in
// and legacy initial credentials which must continue to be accepted as-is.
export function validateAccountPassword(password) {
  const lengthError = validatePassword(password);
  if (lengthError) return lengthError;
  const missing = getAccountPasswordRequirements(password).filter((rule) => !rule.met);
  return missing.length ? `Password needs: ${missing.map((rule) => rule.label).join('; ')}.` : "";
}

export function getAccountPasswordRequirements(password = "") {
  const value = String(password);
  return [
    { label: "8–25 characters", met: value.length >= 8 && value.length <= 25 },
    { label: "an uppercase letter (A–Z)", met: /[A-Z]/.test(value) },
    { label: "a lowercase letter (a–z)", met: /[a-z]/.test(value) },
    { label: "a number (0–9)", met: /\d/.test(value) },
    // Any printable ASCII punctuation counts, not just seven selected symbols.
    { label: "a symbol (for example ! @ # . _ -)", met: /[!-/:-@\[-`{-~]/.test(value) },
    { label: "no spaces or control characters", met: !/[\s\u0000-\u001f\u007f]/.test(value) },
  ];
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
  const passwordError = validatePassword(password);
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

export function validatePasswordStrength(password) {
  if (!password) return { score: 0 };
  const result = zxcvbn(String(password));
  const rawScore = Math.floor(Number(result.guesses_log10 || 0) * 10);
  return { score: Math.min(100, Math.max(0, rawScore)) };
}

export function passwordStrengthLabel(score = 0) {
  const normalized = Math.min(100, Math.max(0, Number(score) || 0));
  if (normalized < 40) return "Weak";
  if (normalized < 65) return "Moderate";
  if (normalized < 100) return "Strong";
  return "Excellent";
}

export const getWeakPasswordAdvice = (value) => {
  const missing = getAccountPasswordRequirements(value).slice(1, 5).filter((rule) => !rule.met).map((rule) => rule.label);
  const advice = "Choose a longer, less predictable password. Avoid common words, dates, and keyboard patterns.";
  return missing.length ? advice + " Try adding " + missing.join(", ") + "." : advice;
};
