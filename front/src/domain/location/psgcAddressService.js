import { API_BASE_URL } from '../../config/api';
import { getRegions, getProvincesByRegion, getCitiesByProvince, getBarangaysByCity } from './addressSelectors';
import { NCR_LOCALITIES, PARANAQUE_BARANGAYS, PARANAQUE_CODE } from './ncrAddressFallback';

const NCR = '130000000';
const isNcrCode = (code) => code === NCR || code === '1300000000';
const requests = new Map();
const sortLocations = (items) => items.slice().sort((left, right) => left.name.localeCompare(right.name, undefined, { sensitivity: 'base' }));
const named = (names) => sortLocations(names.map((name) => ({ name, code: '' })));
const withCodes = (entries) => sortLocations(entries.map(([code, name]) => ({ code, name })));

const isMetroManila = (name) => /\bncr\b|national capital|metro manila/i.test(String(name || ''));

const load = (path, fallback) => {
  if (!path) return Promise.resolve(fallback);
  if (!requests.has(path)) {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 4000);
    requests.set(path, Promise.resolve().then(() => fetch(`${API_BASE_URL}/locations${path}`, { signal: controller.signal }))
      .then((response) => {
        if (!response.ok) throw new Error(`Location lookup failed (${response.status})`);
        return response.json();
      })
      .then((items) => Array.isArray(items) && items.length
        ? items.map((item) => ({ name: String(item.name || ''), code: String(item.code || '') }))
          .filter((item) => item.name && item.code).sort((left, right) => left.name.localeCompare(right.name, undefined, { sensitivity: 'base' }))
        : fallback)
      .catch(() => {
        requests.delete(path);
        return fallback;
      })
      .finally(() => window.clearTimeout(timeout)));
  }
  return requests.get(path);
};

export const psgcRegions = () => load('/regions', named(getRegions()).map((region) =>
  isMetroManila(region.name) ? { ...region, code: NCR } : region));

export const psgcProvinces = (regionCode, regionName) => {
  if (isNcrCode(regionCode) || (!regionCode && isMetroManila(regionName))) return Promise.resolve([{ name: 'Metro Manila', code: `region:${NCR}` }]);
  return load(regionCode ? `/regions/${encodeURIComponent(regionCode)}/provinces` : '', named(getProvincesByRegion(regionName)));
};

export const psgcLocalities = (provinceCode, regionCode, regionName, provinceName) => {
  const regionLevel = String(provinceCode).startsWith('region:');
  const code = regionLevel ? String(provinceCode).slice(7) : provinceCode;
  const path = code && !String(code).startsWith('fallback:')
    ? `/${regionLevel ? 'regions' : 'provinces'}/${encodeURIComponent(code)}/cities-municipalities`
    : '';
  if ((regionLevel && isNcrCode(code)) || (!code && isMetroManila(regionName) && isMetroManila(provinceName))) {
    return load(path, withCodes(NCR_LOCALITIES));
  }
  return load(path, named(getCitiesByProvince(regionName, provinceName)));
};

export const psgcBarangays = (localityCode, regionName, provinceName, cityName) => {
  const isParanaque = [PARANAQUE_CODE, '1381000000'].includes(localityCode) || (!localityCode && isMetroManila(provinceName) && comparable(cityName) === 'paranaque');
  const code = isParanaque ? PARANAQUE_CODE : localityCode;
  const path = code ? `/cities-municipalities/${encodeURIComponent(code)}/barangays` : '';
  if (isParanaque) {
    const known = withCodes(PARANAQUE_BARANGAYS);
    return load(path, known);
  }
  return load(path, named(getBarangaysByCity(regionName, provinceName, cityName)));
};

const comparable = (value) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/\b(city|municipality|province|region|of|the)\b/g, ' ')
  .replace(/[^a-z0-9]+/g, ' ').trim();
const comparableNames = (name) => {
  const text = String(name || '');
  const qualifiers = Array.from(text.matchAll(/\(([^)]+)\)/g), ([, qualifier]) => qualifier);
  return [text, text.replace(/\([^)]+\)/g, ''), ...qualifiers].map(comparable).filter(Boolean);
};
export const matchingLocation = (items, name) => {
  const target = comparable(name);
  if (!target) return null;
  const targets = comparableNames(name);
  return items.find((item) => comparable(item.name) === target)
    || items.find((item) => comparableNames(item.name).some((part) => targets.includes(part)))
    || items.find((item) => comparable(item.name).includes(target) || target.includes(comparable(item.name)))
    || null;
};

export const resolveSavedAddressCodes = async (address) => {
  const regions = await psgcRegions();
  const region = isMetroManila(address.region)
    ? regions.find((item) => item.code === NCR) || { code: NCR, name: 'NCR' }
    : matchingLocation(regions, address.region);
  const province = matchingLocation(await psgcProvinces(region?.code, address.region), address.province);
  const locality = matchingLocation(await psgcLocalities(province?.code, region?.code, address.region, address.province), address.city);
  const barangay = matchingLocation(await psgcBarangays(locality?.code, address.region, address.province, address.city), address.barangay);
  return {
    regionCode: region?.code || '', provinceCode: province?.code || '',
    municipalityCode: locality?.code || '', submunicipalityCode: barangay?.code || '',
  };
};
