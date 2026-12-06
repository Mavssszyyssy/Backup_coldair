import {
  ArrowLeft,
  ArrowRight,
  MapPin,
  Plus,
  Trash,
} from "@phosphor-icons/react";
import { useState } from "react";
import { getPostalCodeCoverageHint, getSuggestedPostalCode, validatePostalCodeForAddress } from "../../domain/location/postalCodeValidation";
import { canonicalizePhMobile, PH_MOBILE_NATIONAL_INPUT_ERROR, PH_MOBILE_NATIONAL_INPUT_MAX_LENGTH, validateDeliveryPhone } from "../../utils/phMobileValidation";
import { useAddressOptions } from "../../domain/location/useAddressOptions";
import { validateHumanText } from "../../domain/textFieldValidation";
import BoutiqueBox from "../common/boutique/BoutiqueBox";
import BoutiqueButton from "../common/boutique/BoutiqueButton";
import BoutiqueGrid from "../common/boutique/BoutiqueGrid";
import BoutiqueInput from "../common/boutique/BoutiqueInput";
import BoutiqueStack from "../common/boutique/BoutiqueStack";
import BoutiqueText from "../common/boutique/BoutiqueText";
import { BQ_COLORS, BQ_SHADOWS } from "../common/boutique/BoutiqueTheme";
import PersistentErrorNotice from "../common/PersistentErrorNotice";
import { translateText } from "../../utils/customerI18n";

const ADDRESS_LEVELS = [
  ["region", "regionCode"],
  ["province", "provinceCode"],
  ["city", "municipalityCode"],
  ["barangay", "submunicipalityCode"],
];

const INITIAL_ADDRESS = {
  region: "",
  province: "",
  city: "",
  barangay: "",
  street: "",
  phone: "",
  postalCode: "",
};

const INITIAL_LOCATION = {
  coordinates: {
    latitude: null,
    longitude: null,
    accuracy: null,
    timestamp: null,
  },
  address: { ...INITIAL_ADDRESS },
  source: "manual",
};

export default function RegisterLocationStep({
  currentLanguage = "English",
  formData,
  onFieldChange,
  onNext,
  onBack,
  loading = false,
}) {
  const t = (value) => translateText(value, currentLanguage);
  // Defensive guard for locations array
  const locations = formData.locations || [];

  const [showAddForm, setShowAddForm] = useState(locations.length === 0);
  const [currentLoc, setCurrentLoc] = useState({ ...INITIAL_LOCATION });
  const [error, setError] = useState("");
  const [phoneInputRejected, setPhoneInputRejected] = useState(false);

  const { regions, provinces, cities, barangays } = useAddressOptions(currentLoc.address, showAddForm);
  const options = { region: regions, province: provinces, city: cities, barangay: barangays };

  const updateField = (field, value) => {
    if (error) setError("");
    const address = { ...currentLoc.address, [field]: value };
    const level = ADDRESS_LEVELS.findIndex(([name]) => name === field);
    if (level >= 0) {
      const [, codeField] = ADDRESS_LEVELS[level];
      address[codeField] = options[field].find((item) => item.name === value)?.code || "";
      for (const [name, code] of ADDRESS_LEVELS.slice(level + 1)) {
        address[name] = "";
        address[code] = "";
      }
      if (level < 3) address.postalCode = getSuggestedPostalCode(address);
    }
    setCurrentLoc({ ...currentLoc, address });
  };

  const addLocation = () => {
    if (phoneInputRejected) {
      setError(PH_MOBILE_NATIONAL_INPUT_ERROR);
      return;
    }
    const address = { ...currentLoc.address, street: currentLoc.address.street.trim() };
    if (["region", "province", "city", "barangay", "street"].some((field) => !address[field])) {
      setError("Complete the region, province, city, barangay, and street address.");
      return;
    }
    const issue = validateHumanText(address.street, { max: 180, label: "Street address", kind: "address" })
      || validateDeliveryPhone(address.phone)
      || validatePostalCodeForAddress(address);
    if (issue) {
      setError(issue);
      return;
    }
    const updated = [...locations, { ...currentLoc, address: { ...address, phone: canonicalizePhMobile(address.phone) } }];
    onFieldChange("locations", updated);
    setCurrentLoc({ ...INITIAL_LOCATION });
    setPhoneInputRejected(false);
    setShowAddForm(false);
    setError("");
  };

  const removeLocation = (index) => {
    const updated = locations.filter((_, i) => i !== index);
    onFieldChange("locations", updated);
    if (updated.length === 0) setShowAddForm(true);
  };

  return (
    <BoutiqueStack
      gap={40}
      className="bq-location-flow bq-fade-in"
      height="100%"
    >
      <BoutiqueBox className="bq-flow-header">
        <BoutiqueText
          variant="h1"
          className="bq-flow-title"
          style={{ letterSpacing: "-0.02em" }}
        >
          {t("Save Location")}
        </BoutiqueText>
        <BoutiqueText
          variant="body"
          className="bq-flow-desc"
          margin="8px 0 0"
          color={BQ_COLORS.inkMuted}
          weight={500}
          style={{ opacity: 0.8 }}
        >
          {t("Add a delivery address now, or skip this step and add it later.")}
        </BoutiqueText>
      </BoutiqueBox>

      {/* LIST OF ADDED LOCATIONS */}
      {locations.length > 0 && (
        <BoutiqueStack gap={12} className="bq-loc-list">
          {locations.map((loc, i) => (
            <BoutiqueBox
              key={i}
              direction="row"
              align="center"
              justify="space-between"
              padding="16px 24px"
              background="white"
              className="bq-loc-item bq-slide-down"
              style={{
                border: `1px solid ${BQ_COLORS.border}`,
                borderRadius: "20px",
                boxShadow: BQ_SHADOWS.soft,
              }}
            >
              <BoutiqueBox
                direction="row"
                align="center"
                gap={16}
                className="bq-loc-item-info"
              >
                <MapPin size={20} weight="fill" color={BQ_COLORS.accent} />
                <BoutiqueBox className="bq-loc-item-text">
                  <BoutiqueText
                    size="14px"
                    weight={700}
                    className="bq-loc-item-city"
                  >
                    {loc.address.city}, {loc.address.barangay}
                  </BoutiqueText>
                  <BoutiqueText
                    size="12px"
                    color={BQ_COLORS.inkMuted}
                    className="bq-loc-item-street"
                  >
                    {[loc.address.street, loc.address.postalCode, loc.address.phone].filter(Boolean).join(" · ")}
                  </BoutiqueText>
                </BoutiqueBox>
              </BoutiqueBox>
              <button
                type="button"
                className="bq-loc-item-remove"
                onClick={() => removeLocation(i)}
              >
                <Trash size={18} weight="bold" />
              </button>
            </BoutiqueBox>
          ))}

          {!showAddForm && (
            <button
              type="button"
              className="bq-add-another-btn"
              onClick={() => setShowAddForm(true)}
            >
              <Plus size={16} weight="bold" /> {t("Add Another Location")}
            </button>
          )}
        </BoutiqueStack>
      )}

      {/* ADD FORM */}
      {showAddForm && (
        <BoutiqueStack
          gap={24}
          padding={32}
          background={BQ_COLORS.bgAlt}
          className="bq-loc-add-form bq-fade-in"
          style={{
            borderRadius: "28px",
            border: `1.5px solid ${BQ_COLORS.border}`,
          }}
        >
          <PersistentErrorNotice
            title={t("Please check the address")}
            message={t(error)}
            onDismiss={() => setError("")}
          />
          <BoutiqueGrid columns="1fr 1fr" gap={20} className="bq-address-grid">
            <BoutiqueInput
              label={t("Region")}
              type="select"
              searchableControl
              value={currentLoc.address.region}
              onChange={(e) => updateField("region", e.target.value)}
              options={regions.map(({ name }) => ({ value: name, label: name }))}
              placeholder={t("Select Region")}
            />
            <BoutiqueInput
              label={t("Province")}
              type="select"
              searchableControl
              value={currentLoc.address.province}
              onChange={(e) => updateField("province", e.target.value)}
              disabled={!currentLoc.address.region}
              options={provinces.map(({ name }) => ({ value: name, label: name }))}
              placeholder={t("Select Province")}
            />
            <BoutiqueInput
              label={t("City / Municipality")}
              type="select"
              searchableControl
              value={currentLoc.address.city}
              onChange={(e) => updateField("city", e.target.value)}
              disabled={!currentLoc.address.province}
              options={cities.map(({ name }) => ({ value: name, label: name }))}
              placeholder={t("Select city or municipality")}
            />
            <BoutiqueInput
              label={t("Barangay")}
              type="select"
              searchableControl
              value={currentLoc.address.barangay}
              onChange={(e) => updateField("barangay", e.target.value)}
              disabled={!currentLoc.address.city}
              options={barangays.map(({ name }) => ({ value: name, label: name }))}
              placeholder={t("Select Barangay")}
            />
            <BoutiqueInput
              label={t("Delivery mobile number")}
              type="tel"
              fixedPrefix="+63"
              autoComplete="tel"
              placeholder="9XXXXXXXXX"
              maxLength={PH_MOBILE_NATIONAL_INPUT_MAX_LENGTH}
              value={currentLoc.address.phone}
              onInputErrorChange={setPhoneInputRejected}
              onChange={(e) => updateField("phone", e.target.value)}
            />
            <BoutiqueInput
              label={t("ZIP Code")}
              autoComplete="postal-code"
              inputMode="numeric"
              maxLength={4}
              hint={getPostalCodeCoverageHint(currentLoc.address)}
              value={currentLoc.address.postalCode}
              onChange={(e) => updateField("postalCode", e.target.value.replace(/\D/g, ""))}
            />
            <BoutiqueBox style={{ gridColumn: "span 2" }}>
              <BoutiqueInput
                maxLength={180}
                label={t("Street Address")}
                placeholder={t("House No., Building, Street")}
                value={currentLoc.address.street}
                onChange={(e) => updateField("street", e.target.value)}
              />
            </BoutiqueBox>
          </BoutiqueGrid>

          <BoutiqueBox
            direction="row"
            justify="flex-end"
            gap={12}
            margin="8px 0 0"
            className="bq-add-form-actions"
          >
            <BoutiqueButton
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowAddForm(false)}
              disabled={locations.length === 0}
            >
              {t("Cancel")}
            </BoutiqueButton>
            <BoutiqueButton type="button" size="sm" onClick={addLocation}>
              {t("Save Location")}
            </BoutiqueButton>
          </BoutiqueBox>
        </BoutiqueStack>
      )}

      <BoutiqueBox
        direction="row"
        align="center"
        gap={16}
        margin="auto 0 0"
        padding="32px 0 0"
        style={{ borderTop: `1px solid ${BQ_COLORS.border}` }}
        className="bq-flow-actions"
      >
        <BoutiqueButton
          type="button"
          variant="ghost"
          size="md"
          onClick={onBack}
          disabled={loading}
          style={{ flex: 1 }}
        >
          <ArrowLeft size={18} weight="bold" /> {t("Back")}
        </BoutiqueButton>

        <BoutiqueButton
          type="button"
          size="md"
          onClick={onNext}
          loading={loading}
          style={{ flex: 2 }}
        >
          {t(locations.length === 0 ? "Skip for now" : "Complete Setup")}{" "}
          <ArrowRight size={18} weight="bold" />
        </BoutiqueButton>
      </BoutiqueBox>

      <style
        dangerouslySetInnerHTML={{
          __html: `
        .bq-loc-item-remove { background: none; border: none; color: ${BQ_COLORS.danger}; cursor: pointer; opacity: 0.4; transition: opacity 0.2s; }
        .bq-loc-item-remove:hover { opacity: 1; }

        .bq-add-another-btn {
            background: ${BQ_COLORS.bg}; border: 1px dashed ${BQ_COLORS.border}; border-radius: 20px;
            padding: 16px; color: ${BQ_COLORS.inkMuted}; font-family: inherit;
            font-weight: 700; font-size: 13px; cursor: pointer; display: flex; align-items: center;
            justify-content: center; gap: 8px; transition: all 0.3s;
        }
        .bq-add-another-btn:hover { border-color: ${BQ_COLORS.accent}; color: ${BQ_COLORS.accent}; background: white; }

        .bq-spin { animation: bq-spin 1s linear infinite; }
        @keyframes bq-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        @keyframes bq-slide-down { from { opacity: 0; transform: translateY(-10px); } to { opacity: 1; transform: translateY(0); } }

        @media (max-width: 640px) {
          .bq-address-grid { grid-template-columns: 1fr !important; }
          .bq-address-grid > * { grid-column: span 1 !important; }
        }
      `,
        }}
      />
    </BoutiqueStack>
  );
}
