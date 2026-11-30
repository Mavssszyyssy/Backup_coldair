export const passwordLengthError = (value) => {
  if (typeof value !== "string" || !value) return "Password is required.";
  if (value.length < 8) return "Password must be at least 8 characters.";
  if (value.length > 25) return "Password must not exceed 25 characters.";
  return "";
};

export const missingPasswordCharacters = (value) => [
  [/[A-Z]/.test(value), "an uppercase letter"],
  [/[a-z]/.test(value), "a lowercase letter"],
  [/\d/.test(value), "a number"],
  [/[!-/:-@\x5b-\x60{-~]/.test(value), "a symbol such as !, @, or #"],
].filter(([met]) => !met).map(([, label]) => label);

export const validateAccountPassword = (value) => {
  const invalidLength = passwordLengthError(value);
  if (invalidLength) return invalidLength;
  const missing = missingPasswordCharacters(value);
  const advice = missing.length ? ["Add " + missing.join(", ") + "."] : [];
  if (/[\s\u0000-\u001f\u007f]/.test(value)) advice.push("Remove spaces and control characters.");
  return advice.length ? "Password: " + advice.join(" ") : "";
};
