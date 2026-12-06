import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  Alert,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import Ionicons from "@expo/vector-icons/Ionicons";
import BottomSheetSelect from "../../../../components/ui/BottomSheetSelect";
import Button from "../../../../components/ui/Button";
import Card from "../../../../components/ui/Card";
import PageHeader from "../../../../components/ui/PageHeader";
import StickyActionBar from "../../../../components/ui/StickyActionBar";
import TextField from "../../../../components/ui/TextField";
import KeyboardAwareScrollView from "../../../../components/ui/KeyboardAwareScrollView";
import { COLORS, FONT, SPACING } from "../../../../constants/theme";
import { getCurrentLocationSnapshot } from "../../../../services/locationService";
import {
  getBarangaysByLocality,
  getLocalitiesByProvince,
  getPhilippineRegions,
  getProvincesByRegion,
} from "../../../../services/philippineAddressService";
import { canonicalizePhMobile, PH_MOBILE_NATIONAL_INPUT_ERROR, PH_MOBILE_NATIONAL_INPUT_MAX_LENGTH, toPhMobileNationalInput, validatePhone, validateRequired } from "../../../../utils/authValidation";
import { getPostalCodeCoverageHint, getSuggestedPostalCode, validatePostalCodeForAddress } from "../../../../services/postalCodeValidation";
import { validateHumanText } from "../../../../utils/textFieldValidation";
import { hasAllLegalConsents, LEGAL_VERSION } from "../../../../services/legalConsent";
import { useRegistrationDraft } from "../../../../context/RegistrationDraftContext";
import { useUserContext } from "../../../../context/UserContext";
import { useInterfaceLanguage } from "../../../../hooks/useInterfaceLanguage";

export default function SignUpStep3() {
  const { t } = useInterfaceLanguage();
  const router = useRouter();
  const { draft, updateDraft } = useRegistrationDraft();
  const { register } = useUserContext();
  const [submittingAction, setSubmittingAction] = useState(null);
  const [phoneInputRejected, setPhoneInputRejected] = useState(false);
  const [form, setForm] = useState({
    region: draft.address.region || "",
    regionCode: draft.address.regionCode || "",
    province: draft.address.province || "",
    provinceCode: draft.address.provinceCode || "",
    municipality: draft.address.municipality || "",
    municipalityCode: draft.address.municipalityCode || "",
    submunicipality: draft.address.submunicipality || "",
    submunicipalityCode: draft.address.submunicipalityCode || "",
    thoroughfare: draft.address.thoroughfare || "",
    phone: draft.address.phone || "",
    postalCode: draft.address.postalCode || "",
    propertyBlockLot: draft.address.propertyBlockLot || "",
    apartmentUnit: draft.address.apartmentUnit || "",
    landmark: draft.address.landmark || "",
    plusCode: draft.address.plusCode || "",
    locationAddress: draft.address.locationAddress || "",
  });
  const [errors, setErrors] = useState({});
  const [locationLoading, setLocationLoading] = useState(false);
  const [regions, setRegions] = useState([]);
  const [provinces, setProvinces] = useState([]);
  const [localities, setLocalities] = useState([]);
  const [barangays, setBarangays] = useState([]);
  const [regionsLoading, setRegionsLoading] = useState(true);
  const [provincesLoading, setProvincesLoading] = useState(false);
  const [localitiesLoading, setLocalitiesLoading] = useState(true);
  const [barangaysLoading, setBarangaysLoading] = useState(false);

  useEffect(() => {
    updateDraft({ address: form });
  }, [form]);

  useEffect(() => {
    let active = true;
    getPhilippineRegions()
      .then((items) => {
        if (active) setRegions(items);
      })
      .finally(() => {
        if (active) setRegionsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (!form.regionCode) {
      setProvinces([]);
      return () => { active = false; };
    }
    setProvincesLoading(true);
    getProvincesByRegion(form.regionCode)
      .then((items) => active && setProvinces(items))
      .finally(() => active && setProvincesLoading(false));
    return () => { active = false; };
  }, [form.regionCode]);

  useEffect(() => {
    let active = true;
    if (!form.provinceCode) {
      setLocalities([]);
      setLocalitiesLoading(false);
      return () => { active = false; };
    }
    setLocalitiesLoading(true);
    getLocalitiesByProvince(form.provinceCode, form.regionCode)
      .then((items) => active && setLocalities(items))
      .finally(() => active && setLocalitiesLoading(false));
    return () => { active = false; };
  }, [form.provinceCode, form.regionCode]);

  useEffect(() => {
    let active = true;

    if (!form.municipalityCode) {
      setBarangays([]);
      return () => {
        active = false;
      };
    }

    setBarangaysLoading(true);
    getBarangaysByLocality(form.municipalityCode)
      .then((items) => {
        if (active) setBarangays(items);
      })
      .finally(() => {
        if (active) setBarangaysLoading(false);
      });

    return () => {
      active = false;
    };
  }, [form.municipalityCode]);

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: "" }));
  };

  const handleRegionSelect = (item) => {
    setForm((prev) => ({
      ...prev,
      region: item.name,
      regionCode: item.code,
      postalCode: "",
      province: "",
      provinceCode: "",
      municipality: "",
      municipalityCode: "",
      submunicipality: "",
      submunicipalityCode: "",
    }));
    setErrors((prev) => ({
      ...prev,
      region: "",
      province: "",
      municipality: "",
      submunicipality: "",
      postalCode: "",
    }));
  };

  const handleProvinceSelect = (item) => {
    setForm((prev) => ({
      ...prev,
      province: item.name,
      provinceCode: item.code,
      postalCode: "",
      municipality: "",
      municipalityCode: "",
      submunicipality: "",
      submunicipalityCode: "",
    }));
    setErrors((prev) => ({
      ...prev,
      province: "",
      municipality: "",
      submunicipality: "",
      postalCode: "",
    }));
  };

  const handleMunicipalitySelect = (item) => {
    setForm((prev) => ({
      ...prev,
      municipality: item.name,
      municipalityCode: item.code,
      postalCode: getSuggestedPostalCode({ ...prev, city: item.name }),
      submunicipality: "",
      submunicipalityCode: "",
    }));
    setErrors((prev) => ({ ...prev, municipality: "", submunicipality: "", postalCode: "" }));
  };

  const handleBarangaySelect = (item) => {
    setForm((prev) => ({
      ...prev,
      submunicipality: item.name,
      submunicipalityCode: item.code,
    }));
    setErrors((prev) => ({ ...prev, submunicipality: "" }));
  };

  const handleGetLocation = async () => {
    setLocationLoading(true);
    try {
      const snapshot = await getCurrentLocationSnapshot();
      setForm((prev) => ({
        ...prev,
        plusCode: snapshot.plusCode || "",
        locationAddress: snapshot.displayAddress || "",
      }));

      if (snapshot.plusCode) {
        Alert.alert(t("Location Found"), `Plus Code: ${snapshot.plusCode}`);
      }
    } catch (error) {
      Alert.alert(
        t("Location Error"),
        t(error?.message || "Unable to get location."),
      );
    } finally {
      setLocationLoading(false);
    }
  };

  const buildAddress = (includeAddress) => {
    const address = includeAddress
      ? [
          form.apartmentUnit.trim(),
          form.propertyBlockLot.trim(),
          form.thoroughfare.trim(),
          form.submunicipality.trim(),
          form.municipality.trim(),
          form.province.trim(),
          form.region.trim(),
        ]
          .filter(Boolean)
          .join(", ")
      : "";

    return {
        address,
        region: includeAddress ? form.region.trim() : "",
        regionCode: includeAddress ? form.regionCode : "",
        province: includeAddress ? form.province.trim() : "",
        provinceCode: includeAddress ? form.provinceCode : "",
        municipality: includeAddress ? form.municipality.trim() : "",
        submunicipality: includeAddress ? form.submunicipality.trim() : "",
        thoroughfare: includeAddress ? form.thoroughfare.trim() : "",
        propertyBlockLot: includeAddress ? form.propertyBlockLot.trim() : "",
        apartmentUnit: includeAddress ? form.apartmentUnit.trim() : "",
        landmark: includeAddress ? form.landmark.trim() : "",
        plusCode: includeAddress ? form.plusCode.trim() : "",
        municipalityCode: includeAddress ? form.municipalityCode : "",
        submunicipalityCode: includeAddress ? form.submunicipalityCode : "",
    };
  };

  const validateAddress = (includeAddress = false) => {
    const nextErrors = {};

    if (includeAddress) {
      [
        ["region", "Region"],
        ["province", "Province"],
        ["municipality", "City or municipality"],
        ["submunicipality", "Barangay"],
        ["thoroughfare", "Street address"],
      ].forEach(([field, label]) => {
        const error = validateRequired(form[field], label);
        if (error) nextErrors[field] = t(error);
      });
      const streetQualityError = validateHumanText(form.thoroughfare, { max: 180, label: "Street address", kind: "address" });
      if (streetQualityError && !nextErrors.thoroughfare) nextErrors.thoroughfare = t(streetQualityError);
      const phoneError = phoneInputRejected
        ? PH_MOBILE_NATIONAL_INPUT_ERROR
        : validatePhone(form.phone);
      if (phoneError) nextErrors.phone = t(phoneError);
      const postalCodeError = validatePostalCodeForAddress({ ...form, city: form.municipality });
      if (postalCodeError) nextErrors.postalCode = t(postalCodeError);
      const combinedStreet = [form.apartmentUnit, form.propertyBlockLot, form.thoroughfare]
        .map(value => value.trim()).filter(Boolean).join(", ");
      if (!nextErrors.thoroughfare && combinedStreet.length > 180) {
        nextErrors.thoroughfare = t("Street address must be 180 characters or fewer.");
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return false;
    }

    return true;
  };

  const submitRegistration = async (includeAddress) => {
    if (submittingAction || !validateAddress(includeAddress)) return;
    if (!hasAllLegalConsents(draft.legalConsent) || !draft.emailVerified || !draft.registrationVerificationToken || !draft.name_first || !draft.name_last || !draft.password) {
      Alert.alert(t("Registration incomplete"), t("Please finish the earlier account steps before creating your account."));
      router.replace("/sign-up/step/0");
      return;
    }
    const address = buildAddress(includeAddress);
    const addressStreet = [address.apartmentUnit, address.propertyBlockLot, address.thoroughfare].filter(Boolean).join(", ");
    const primaryLocation = {
      coordinates: { latitude: null, longitude: null, accuracy: null, timestamp: null },
      address: {
        region: address.region, regionCode: address.regionCode,
        province: address.province, provinceCode: address.provinceCode,
        city: address.municipality, municipalityCode: address.municipalityCode,
        barangay: address.submunicipality, submunicipalityCode: address.submunicipalityCode,
        street: addressStreet, postalCode: form.postalCode.trim(),
        phone: canonicalizePhMobile(form.phone),
      },
      source: "manual",
    };
    setSubmittingAction(includeAddress ? "save" : "skip");
    try {
      const result = await register({
        name_first: draft.name_first.trim(), name_last: draft.name_last.trim(), suffix: draft.suffix.trim(),
        alias: draft.alias.trim(), email: draft.email.trim(), password: draft.password,
        role: "customer", phone: "", contact_method: "email", messenger_handle: "",
        address: address.address, municipality: address.municipality,
        municipality_code: address.municipalityCode, submunicipality: address.submunicipality,
        submunicipality_code: address.submunicipalityCode, thoroughfare: address.thoroughfare,
        property_block_lot: address.propertyBlockLot, apartment_unit: address.apartmentUnit,
        landmark: address.landmark, plus_code: address.plusCode,
        locations: includeAddress ? [primaryLocation] : [],
        legalConsent: { ...draft.legalConsent, version: LEGAL_VERSION },
        registrationVerificationToken: draft.registrationVerificationToken,
      });
      if (!result.success) {
        Alert.alert(t("Registration Failed"), t(result.error || "Unable to create account."));
        return;
      }
      router.replace({ pathname: "/customer/oobe", params: { registered: "1" } });
    } catch (error) {
      Alert.alert(t("Registration Failed"), t(error?.message || "Unable to create account right now."));
    } finally {
      setSubmittingAction(null);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <KeyboardAwareScrollView
        contentContainerStyle={{
          flexGrow: 1,
          padding: SPACING.md,
        }}
      >
        <PageHeader
          title={t("Create Account")}
          subtitle={t("Step 4 of 4: Optional delivery address")}
          color={COLORS.primary}
          onBack={() => router.back()}
        />

        <Card>
          <View style={{ marginBottom: SPACING.sm }}>
            <Text style={{ color: COLORS.textPrimary, fontSize: FONT.base, fontWeight: FONT.bold }}>
              {t("Delivery Address (Optional)")}
            </Text>
            <Text style={{ color: COLORS.textSecondary, fontSize: FONT.sm, marginTop: 3 }}>
              {t("Add this now for faster checkout, or skip it and add it when you are ready to order.")}
            </Text>
          </View>
          <BottomSheetSelect translate={t}
            label={t("Region")}
            value={form.region}
            placeholder={t("Select region")}
            items={regions}
            loading={regionsLoading}
            error={errors.region}
            emptyMessage={t("No regions found. Check your connection and try again.")}
            onSelect={handleRegionSelect}
          />
          <BottomSheetSelect translate={t}
            label={t("Province")}
            value={form.province}
            placeholder={t("Select province")}
            items={provinces}
            loading={provincesLoading}
            disabled={!form.regionCode}
            error={errors.province}
            emptyMessage={t(form.regionCode ? "No provinces found." : "Select a region first.")}
            onSelect={handleProvinceSelect}
          />
          <BottomSheetSelect translate={t}
            label={t("City or municipality")}
            value={form.municipality}
            placeholder={t("City or municipality")}
            items={localities}
            loading={localitiesLoading}
            disabled={!form.provinceCode}
            error={errors.municipality}
            emptyMessage={t(form.provinceCode ? "No city or municipality matched your search." : "Select a province first.")}
            onSelect={handleMunicipalitySelect}
          />
          <BottomSheetSelect translate={t}
            label={t("Barangay or district")}
            value={form.submunicipality}
            placeholder={t("Barangay or district")}
            items={barangays}
            loading={barangaysLoading}
            disabled={!form.municipalityCode}
            error={errors.submunicipality}
            emptyMessage={
              t(form.municipalityCode
                ? "No barangays matched your search."
                : "Select a city or municipality first.")
            }
            onSelect={handleBarangaySelect}
          />
          <TextField
            maxLength={180}
            label={t("Street address")}
            value={form.thoroughfare}
            onChangeText={(value) => updateField("thoroughfare", value)}
            placeholder={t("Street name")}
            error={errors.thoroughfare}
          />
          <TextField
            label={t("Delivery mobile number")}
            fixedPrefix="+63"
            maxLength={PH_MOBILE_NATIONAL_INPUT_MAX_LENGTH}
            value={toPhMobileNationalInput(form.phone)}
            onInputErrorChange={setPhoneInputRejected}
            onChangeText={(value) => updateField("phone", value)}
            keyboardType="phone-pad"
            placeholder="9XXXXXXXXX"
            error={errors.phone}
            showKeyboardDone
          />
          <TextField
            label={t("ZIP code")}
            maxLength={4}
            value={form.postalCode}
            onChangeText={(value) => updateField("postalCode", value.replace(/\D/g, ""))}
            keyboardType="number-pad"
            error={errors.postalCode}
            helperText={getPostalCodeCoverageHint({ ...form, city: form.municipality }) ? t(getPostalCodeCoverageHint({ ...form, city: form.municipality })) : ""}
            showKeyboardDone
          />
          <TextField
            maxLength={80}
            label={t("Property, Block, or Lot")}
            value={form.propertyBlockLot}
            onChangeText={(value) => updateField("propertyBlockLot", value)}
            placeholder={t("Block 5, Lot 12")}
          />
          <TextField
            maxLength={80}
            label={t("Apartment Unit")}
            value={form.apartmentUnit}
            onChangeText={(value) => updateField("apartmentUnit", value)}
            placeholder={t("Unit 101")}
          />
          <TextField
            maxLength={180}
            label={t("Landmark(s) (optional)")}
            value={form.landmark}
            onChangeText={(value) => updateField("landmark", value)}
            placeholder={t("Near the church")}
          />

          {form.plusCode ? (
            <View
              style={{
                backgroundColor: COLORS.primaryLight,
                borderRadius: 8,
                padding: SPACING.md,
                marginTop: SPACING.sm,
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  marginBottom: SPACING.xs,
                }}
              >
                <Ionicons name="location" size={20} color={COLORS.primary} />
                <Text
                  style={{
                    fontSize: FONT.lg,
                    fontWeight: "800",
                    color: COLORS.textPrimary,
                    marginLeft: SPACING.xs,
                  }}
                >
                  {form.plusCode}
                </Text>
              </View>
              <Text style={{ color: COLORS.textSecondary, fontSize: FONT.sm }}>
                {form.locationAddress || t("Location found")}
              </Text>
              <TouchableOpacity
                onPress={handleGetLocation}
                disabled={locationLoading}
                activeOpacity={0.7}
                style={{
                  marginTop: SPACING.sm,
                  paddingVertical: SPACING.xs,
                  flexDirection: "row",
                  alignItems: "center",
                }}
              >
                <Ionicons
                  name="location-sharp"
                  size={16}
                  color={COLORS.primary}
                />
                <Text
                  style={{
                    color: COLORS.primary,
                    fontSize: 12,
                    marginLeft: SPACING.xs,
                  }}
                >
                  {t("Refresh Location")}
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <Button
              title={t(locationLoading ? "Getting location..." : "Get Location")}
              onPress={handleGetLocation}
              variant="secondary"
              loading={locationLoading}
              disabled={locationLoading}
              style={{ marginTop: SPACING.sm }}
              leftIcon={
                <Ionicons
                  name="location-sharp"
                  size={18}
                  color={COLORS.primary}
                />
              }
            />
          )}
        </Card>

      </KeyboardAwareScrollView>
      <StickyActionBar>
        <View style={{ flexDirection: "row", gap: SPACING.sm }}>
          <Button
            title={t(submittingAction === "skip" ? "Creating account..." : "Skip for now")}
            onPress={() => submitRegistration(false)}
            variant="secondary"
            disabled={Boolean(submittingAction)}
            style={{ flex: 1 }}
          />
          <Button
            title={t(submittingAction === "save" ? "Creating account..." : "Save Location")}
            onPress={() => submitRegistration(true)}
            variant="primary"
            disabled={Boolean(submittingAction)}
            style={{ flex: 1 }}
            leftIcon={<Ionicons name="arrow-forward-sharp" size={18} color={COLORS.surface} />}
          />
        </View>
      </StickyActionBar>
    </SafeAreaView>
  );
}
