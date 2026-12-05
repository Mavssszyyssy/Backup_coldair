import AsyncStorage from "@react-native-async-storage/async-storage";
import { getBarangaysByLocality, getLocalitiesByProvince, getPhilippineRegions, getProvincesByRegion, resolvePhilippineAddressSelection } from "./philippineAddressService";
import { dropdownSearch } from "./dropdownSearch";

jest.mock("@react-native-async-storage/async-storage", () => require("@react-native-async-storage/async-storage/jest/async-storage-mock"));

jest.mock("../constants/config", () => ({ API_BASE: "https://example.test/api" }));

test("mobile reads the current nationwide directory and refreshes stale lists", async () => {
  const originalFetch = global.fetch;
  const result = {
    "/regions": [{ name: "Negros Island Region (NIR)", code: "1800000000" }],
    "/regions/1800000000/provinces": [{ name: "Negros Occidental", code: "064500000" }],
    "/provinces/064500000/cities-municipalities": [{ name: "City of Bacolod", code: "064501000", isCity: true }],
    "/cities-municipalities/064501000/barangays": [{ name: "Mandalagan", code: "064501023" }],
  };
  global.fetch = jest.fn(async (url) => ({
    ok: true,
    json: async () => result[url.replace("https://example.test/api/locations", "")],
  }));
  await AsyncStorage.setItem("psgc_regions_v3", JSON.stringify({
    savedAt: 0, items: [{ name: "Old region", code: "000" }],
  }));
  try {
    const [region] = await getPhilippineRegions();
    expect(region.name).toBe("Negros Island Region (NIR)");
    const [province] = await getProvincesByRegion(region.code);
    const [city] = await getLocalitiesByProvince(province.code, region.code);
    expect(city).toMatchObject({ name: "City of Bacolod", code: "064501000", isCity: true });
    expect(await getBarangaysByLocality(city.code)).toEqual([
      expect.objectContaining({ name: "Mandalagan" }),
    ]);
    expect(global.fetch).toHaveBeenCalledTimes(4);
    await getPhilippineRegions();
    expect(global.fetch).toHaveBeenCalledTimes(4);
  } finally {
    await AsyncStorage.clear();
    global.fetch = originalFetch;
  }
});

test("mobile sorts both fresh address caches and offline fallback options A to Z", async () => {
  const originalFetch = global.fetch;
  global.fetch = jest.fn().mockRejectedValue(new Error("Offline"));
  await AsyncStorage.clear();
  try {
    const fallbackRegions = await getPhilippineRegions();
    expect(fallbackRegions.map((item) => item.name)).toEqual(
      fallbackRegions.map((item) => item.name).slice().sort((left, right) => left.localeCompare(right, undefined, { sensitivity: "base" })),
    );

    global.fetch.mockClear();
    await AsyncStorage.setItem("psgc_provinces_v3_test", JSON.stringify({
      savedAt: Date.now(),
      items: [
        { code: "z", name: "Zulu Province", displayName: "Zulu Province" },
        { code: "a", name: "Alpha Province", displayName: "Alpha Province" },
      ],
    }));
    const cached = await getProvincesByRegion("test");
    expect(cached.map((item) => item.name)).toEqual(["Alpha Province", "Zulu Province"]);
    expect(global.fetch).not.toHaveBeenCalled();
  } finally {
    await AsyncStorage.clear();
    global.fetch = originalFetch;
  }
});

test("Parañaque and its barangays are searchable when the cached city list is incomplete", async () => {
  const originalFetch = global.fetch;
  global.fetch = jest.fn().mockRejectedValue(new Error("Offline"));
  await AsyncStorage.setItem("psgc_localities_v2_region:130000000_130000000", JSON.stringify([
    { code: "137404000", name: "Quezon City", displayName: "Quezon City" },
  ]));
  try {
    const options = await getLocalitiesByProvince("region:130000000", "130000000");
    const [match] = options.filter((item) => dropdownSearch("paranaque")(item.displayName, item.code));
    expect(match).toMatchObject({ code: "137604000", name: "City of Parañaque" });
    expect(await getBarangaysByLocality(match.code)).toHaveLength(16);
    const address = await resolvePhilippineAddressSelection({
      region: "NCR", province: "Metro Manila", city: "Paranaque", barangay: "Santo Nino",
    });
    expect(address.barangay).toMatchObject({ code: "137604005", name: "Santo Niño" });
  } finally {
    global.fetch = originalFetch;
  }
});
