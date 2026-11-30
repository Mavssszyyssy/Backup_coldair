import { apiRequest } from "../../config/api";

const BRANCHES = [
  'Bulacan',
  'Cavite',
  'Laguna',
  'Bataan',
  'Pangasinan',
  'Ilocos',
];

const toSearchParams = (address = {}) => {
  const params = new URLSearchParams();
  ["city", "province", "region", "barangay", "street"].forEach((field) => {
    const value = String(address[field] || "").trim();
    if (value) params.set(field, value);
  });
  return params.toString();
};

// Branch coverage belongs to the backend. This prevents a browser build from
// keeping an obsolete service-area map after Super Admin updates coverage.
export const resolveConfiguredBranch = async (address = {}, options) => {
  const query = toSearchParams(address);
  if (!query) return "";
  try {
    const result = await apiRequest(`/branches/resolve?${query}`, options);
    return result?.serviceable ? String(result.branch || "") : "";
  } catch (error) {
    if (error?.status === 422) return "";
    throw error;
  }
};

// Kept as a safe, no-assignment fallback for older callers. Checkout and shop
// use resolveConfiguredBranch so an unknown address is never shown as Bulacan.
export const resolvePreferredBranch = () => "";

export const getBranchSearchOrder = (preferredBranch) =>
  preferredBranch ? [preferredBranch, ...BRANCHES.filter((branch) => branch !== preferredBranch)] : [];
