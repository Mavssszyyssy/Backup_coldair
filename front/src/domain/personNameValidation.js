export const PERSON_NAME_MAX_LENGTH = 20;
import { validateHumanText } from "./textFieldValidation";
export const FULL_NAME_MAX_LENGTH = PERSON_NAME_MAX_LENGTH * 2 + 1;

export const sanitizePersonNameInput = (value = "") => String(value || "")
  .replace(/[^\p{L}\p{M}’'.\- ]/gu, "");

export const validatePersonName = (value, label = "Name") => {
  const text = String(value || "").trim();
  if (!text) return `${label} is required`;
  if (text.length < 2 || text.length > PERSON_NAME_MAX_LENGTH) return `${label} must be 2–${PERSON_NAME_MAX_LENGTH} characters`;
  const words = text.toLocaleLowerCase().match(/[\p{L}\p{M}]+/gu) || [];
  if (words.some((word, index) => (
    (index >= 2 && word === words[index - 1] && word === words[index - 2]) ||
    (index >= 3 && word === words[index - 2] && words[index - 1] === words[index - 3])
  ))) return `${label} contains repeated words`;
  if (/[^\S ]| {2,}/u.test(text)) return `${label} may use single spaces between name parts.`;
  if (!text.split(" ").every((part) => /^[\p{L}\p{M}]+(?:[’'-][\p{L}\p{M}]+)*\.?$/u.test(part))) return `${label} may contain letters, spaces, apostrophes, periods, and hyphens only`;
  if (/(.)\1{4,}/iu.test(text)) return `${label} contains too many repeated characters`;
  return validateHumanText(text, { max: PERSON_NAME_MAX_LENGTH, label, kind: "person" });
};

export const validateFullName = (value) => {
  const text = String(value || "").trim();
  if (/[^\S ]| {2,}/u.test(text)) {
    return "Full name may use single spaces between name parts.";
  }
  const [first, ...last] = text.split(" ");
  return validatePersonName(first, "First name") || validatePersonName(last.join(" "), "Last name");
};
