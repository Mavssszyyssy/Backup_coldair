import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { getBarangaysByCity, getCitiesByProvince } from './addressSelectors';

let service;
beforeEach(async () => {
  vi.resetModules();
  service = await import('./psgcAddressService');
});
afterEach(() => vi.unstubAllGlobals());

it('uses the same PSGC region, NCR and locality identity structure as mobile', async () => {
  const { psgcRegions, psgcProvinces, psgcLocalities, psgcBarangays, matchingLocation } = service;
  const fetchMock = vi.fn(async (url) => ({
    ok: true,
    json: async () => url.endsWith('/regions')
      ? [{ name: 'National Capital Region', code: '130000000' }]
      : url.includes('/cities-municipalities/') && url.endsWith('/barangays')
        ? [{ name: 'Central Signal Village', code: '137607005' }]
        : [{ name: 'Taguig', code: '137607000' }],
  }));
  vi.stubGlobal('fetch', fetchMock);
  expect(await psgcRegions()).toContainEqual({ name: 'National Capital Region', code: '130000000' });
  expect(await psgcProvinces('130000000', 'National Capital Region'))
    .toEqual([{ name: 'Metro Manila', code: 'region:130000000' }]);
  expect(await psgcLocalities('region:130000000', '130000000', 'National Capital Region', 'Metro Manila'))
    .toContainEqual({ name: 'Taguig', code: '137607000' });
  expect(await psgcBarangays('137607000', 'National Capital Region', 'Metro Manila', 'Taguig'))
    .toContainEqual({ name: 'Central Signal Village', code: '137607005' });
  expect(fetchMock.mock.calls.map(([url]) => new URL(url).pathname)).toEqual([
    '/api/locations/regions',
    '/api/locations/regions/130000000/cities-municipalities',
    '/api/locations/cities-municipalities/137607000/barangays',
  ]);
  expect(matchingLocation([{ name: 'Region IV-A (CALABARZON)', code: '040000000' }], 'CALABARZON (Region IV-A)').code).toBe('040000000');
});

it('includes Parañaque at signup and resolves a saved address even if its barangay lookup is offline', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Offline')));
  const city = 'City of Parañaque';
  expect(getCitiesByProvince('NCR', 'Metro Manila')).toContain(city);
  expect(getBarangaysByCity('NCR', 'Metro Manila', city)).toHaveLength(16);
  expect(await service.resolveSavedAddressCodes({
    region: 'NCR', province: 'Metro Manila', city: 'Paranaque', barangay: 'Baclaran',
  })).toEqual({
    regionCode: '130000000', provinceCode: 'region:130000000',
    municipalityCode: '137604000', submunicipalityCode: '137604001',
  });
});

it('keeps address options in A-to-Z order from live data and offline fallback data', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url) => ({
    ok: true,
    json: async () => url.endsWith('/regions')
      ? [{ name: 'Zulu Region', code: 'z' }, { name: 'Alpha Region', code: 'a' }]
      : [],
  })));
  const live = await service.psgcRegions();
  expect(live.map((item) => item.name)).toEqual(['Alpha Region', 'Zulu Region']);

  vi.resetModules();
  service = await import('./psgcAddressService');
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Offline')));
  const fallback = await service.psgcRegions();
  expect(fallback.map((item) => item.name)).toEqual(
    fallback.map((item) => item.name).slice().sort((left, right) => left.localeCompare(right, undefined, { sensitivity: 'base' })),
  );
});
