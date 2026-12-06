import postalCodeRules from "./postalCodeRules.json";

const normalize = (value) => String(value || "")
  .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .toLowerCase()
  .replace(/\b(?:city|municipality|province)\s+of\b/g, " ")
  .replace(/\b(city|municipality|province)\b/g, " ")
  .replace(/\s+/g, " ").trim();
const normalizeRegion = (value) => {
  const text = normalize(value);
  if (text.includes("ncr") || text.includes("national capital") || text.includes("metro manila")) return "ncr";
  if (text.includes("calabarzon") || text.includes("iv a")) return "calabarzon";
  if (text.includes("central luzon")) return "central luzon";
  if (text.includes("ilocos")) return "ilocos region";
  return text;
};
const keyFor = ({ region, province, city, municipality }) => [normalizeRegion(region), normalize(province), normalize(city || municipality)].join("|");
const postalCodeRulesByCode = postalCodeRules.$codes || {};
const postalCodeLocationsByCode = postalCodeRules.$locations || {};
const namedPostalCodeRules = Object.entries(postalCodeRules).filter(([key]) => !key.startsWith("$"));
const normalizedPostalCodeRules = Object.fromEntries(
  namedPostalCodeRules.map(([key, value]) => {
    const [region, province, city] = key.split("|");
    return [keyFor({ region, province, city }), value];
  }),
);
const normalizedRuleLocations = Object.keys(normalizedPostalCodeRules).map((key) => {
  const [region, province, city] = key.split("|");
  return { region, province, city };
});
const addressForKey = (key) => {
  const [region, province, city] = key.split("|");
  return { region, province, city };
};

export const getPostalCodeRules = (address = {}) => {
  const code = String(address.municipalityCode || address.cityCode || "").trim();
  if (Object.hasOwn(postalCodeRulesByCode, code)) return postalCodeRulesByCode[code];
  const key = keyFor(address);
  return Object.hasOwn(normalizedPostalCodeRules, key) ? normalizedPostalCodeRules[key] : [];
};

export const hasPostalCodeListing = (address = {}) => getPostalCodeRules(address).length > 0;

export const getPostalCodeCoverageHint = (address = {}) => {
  const code = String(address.municipalityCode || address.cityCode || "").trim();
  const hasLocation = (code && Object.hasOwn(postalCodeLocationsByCode, code))
    || Object.hasOwn(normalizedPostalCodeRules, keyFor(address));
  return hasLocation && !hasPostalCodeListing(address)
    ? "A ZIP code is not published for this locality in the current PHLPost listing. Please confirm the code with your local post office."
    : "";
};

const cityExistsAtAnotherLocation = (address = {}) => {
  const city = normalize(address.city || address.municipality);
  return Boolean(city) && normalizedRuleLocations.some((location) => location.city === city);
};

export const getSuggestedPostalCode = (address = {}) => {
  const rules = getPostalCodeRules(address);
  return rules.length === 1 && /^\d{4}$/.test(rules[0]) ? rules[0] : "";
};

const matchesRule = (value, rule) => {
  if (/^\d{4}-\d{4}$/.test(rule)) {
    const [start, end] = rule.split("-").map(Number);
    const number = Number(value);
    return number >= start && number <= end;
  }
  return value === rule;
};

export function validatePostalCodeForAddress(address = {}) {
  const postalCode = String(address.postalCode || "").trim();
  if (!postalCode) return "ZIP code is required.";
  if (!/^\d{4}$/.test(postalCode)) return "ZIP code must contain exactly 4 digits.";
  const code = String(address.municipalityCode || address.cityCode || "").trim();
  const codeLocation = postalCodeLocationsByCode[code];
  const hasLocationLabels = address.region && address.province && (address.city || address.municipality);
  if (codeLocation && hasLocationLabels && keyFor(address) !== keyFor(addressForKey(codeLocation))) {
    return "Selected city, province, and region do not match.";
  }
  const rules = getPostalCodeRules(address);
  if (!rules.length) {
    if (!Object.hasOwn(normalizedPostalCodeRules, keyFor(address)) && cityExistsAtAnotherLocation(address)) {
      return "Selected city, province, and region do not match.";
    }
    // Some newly created municipalities have no ZIP published by PHLPost yet.
    return "";
  }
  if (rules.some((rule) => matchesRule(postalCode, rule))) return "";
  return `ZIP code does not match ${address.city || address.municipality || "the selected city"}.`;
}
