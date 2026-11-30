import { useEffect, useState } from 'react';
import { psgcRegions, psgcProvinces, psgcLocalities, psgcBarangays } from './psgcAddressService';

export function useAddressOptions(address, enabled = true) {
  const { region, regionCode, province, provinceCode, city, municipalityCode } = address;
  const [regions, setRegions] = useState([]);
  const [provinces, setProvinces] = useState([]);
  const [cities, setCities] = useState([]);
  const [barangays, setBarangays] = useState([]);

  useEffect(() => {
    let active = enabled;
    if (active) psgcRegions().then((items) => { if (active) setRegions(items); });
    return () => { active = false; };
  }, [enabled]);

  useEffect(() => {
    let active = enabled;
    setProvinces([]);
    if (active && region) psgcProvinces(regionCode, region).then((items) => { if (active) setProvinces(items); });
    return () => { active = false; };
  }, [enabled, region, regionCode]);

  useEffect(() => {
    let active = enabled;
    setCities([]);
    if (active && province) psgcLocalities(provinceCode, regionCode, region, province).then((items) => { if (active) setCities(items); });
    return () => { active = false; };
  }, [enabled, region, regionCode, province, provinceCode]);

  useEffect(() => {
    let active = enabled;
    setBarangays([]);
    if (active && city) psgcBarangays(municipalityCode, region, province, city).then((items) => { if (active) setBarangays(items); });
    return () => { active = false; };
  }, [enabled, region, province, city, municipalityCode]);

  return { regions, provinces, cities, barangays };
}
