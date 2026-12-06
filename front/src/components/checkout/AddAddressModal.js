import SearchableSelect from "../common/SearchableSelect";
import AddressSearchSelect from "../common/AddressSearchSelect";
import { useEffect, useId, useState } from 'react';
import { resolveSavedAddressCodes } from '../../domain/location/psgcAddressService';
import { useAddressOptions } from '../../domain/location/useAddressOptions';
import {
  getPostalCodeCoverageHint,
  getSuggestedPostalCode,
  validatePostalCodeForAddress,
} from '../../domain/location/postalCodeValidation';
import { translateText } from '../../utils/customerI18n';
import { sanitizeUnsupportedTextInput, validateHumanText } from '../../domain/textFieldValidation';
import { canonicalizePhMobile, PH_MOBILE_NATIONAL_INPUT_ERROR, PH_MOBILE_NATIONAL_INPUT_MAX_LENGTH, sanitizePhMobileNationalInput, toPhMobileNationalInput, validateDeliveryPhone } from '../../utils/phMobileValidation';
import './AddAddressModal.css';

const includeSavedLocation = (options, savedValue) =>
  savedValue && !options.some((item) => item.name === savedValue) ? [{ name: savedValue, code: '' }, ...options] : options;

const validateAddress = (address) => {
  const errors = [];
  if (!address.name?.trim()) errors.push('Recipient name is required.');
  else {
    const nameError = validateHumanText(address.name, { max: 60, label: 'Recipient name', kind: 'person' });
    if (nameError) errors.push(nameError);
  }
  if (!address.region?.trim()) errors.push('Region is required.');
  if (!address.province?.trim()) errors.push('Province is required.');
  if (!address.barangay?.trim()) errors.push('Barangay is required.');
  if (!address.street?.trim()) errors.push('Street address is required.');
  else {
    const streetError = validateHumanText(address.street, { max: 180, label: 'Street address', kind: 'address' });
    if (streetError) errors.push(streetError);
  }
  if (!address.city?.trim()) errors.push('City is required.');
  const phoneError = validateDeliveryPhone(address.phone);
  if (phoneError) errors.push(phoneError);

  const postalCodeError = validatePostalCodeForAddress(address);
  if (postalCodeError) errors.push(postalCodeError);

  return errors;
};

function AddAddressModal({
  onClose,
  onSave,
  initialAddress = null,
  title = 'Add New Address',
  saveLabel = 'Save Address',
  isSaving = false,
  backendErrors = {},
  language = 'English',
}) {
  const t = (value) => translateText(value, language);
  const titleId = useId();
  const [address, setAddress] = useState({
    type: initialAddress?.type || 'home',
    label: initialAddress?.label || '',
    name: initialAddress?.name || '',
    region: initialAddress?.region || '',
    regionCode: initialAddress?.regionCode || '',
    province: initialAddress?.province || '',
    provinceCode: initialAddress?.provinceCode || '',
    barangay: initialAddress?.barangay || '',
    submunicipalityCode: initialAddress?.submunicipalityCode || '',
    street: initialAddress?.street || '',
    city: initialAddress?.city || '',
    municipalityCode: initialAddress?.municipalityCode || '',
    postalCode: initialAddress?.postalCode || '',
    phone: toPhMobileNationalInput(initialAddress?.phone || ''),
    isDefault: Boolean(initialAddress?.isDefault)
  });
  
  const [serverMessage, setServerMessage] = useState('');
  const [phoneInputRejected, setPhoneInputRejected] = useState(false);
  const addressOptions = useAddressOptions(address);
  const regions = includeSavedLocation(addressOptions.regions, address.region);
  const provinces = includeSavedLocation(addressOptions.provinces, address.province);
  const cities = includeSavedLocation(addressOptions.cities, address.city);
  const barangays = includeSavedLocation(addressOptions.barangays, address.barangay);

  useEffect(() => {
    if (!initialAddress || (initialAddress.regionCode && initialAddress.provinceCode && initialAddress.municipalityCode)) return undefined;
    let active = true;
    resolveSavedAddressCodes(initialAddress).then((codes) => {
      if (active) setAddress((previous) => previous.region === initialAddress.region && previous.province === initialAddress.province && previous.city === initialAddress.city
        ? { ...previous, ...Object.fromEntries(Object.entries(codes).filter(([, code]) => code)) }
        : previous);
    });
    return () => { active = false; };
  }, [initialAddress]);

  const setAddressField = (field, value) => {
    if (['label', 'street'].includes(field)) value = sanitizeUnsupportedTextInput(value, address[field]);
    if (field === 'phone') {
      value = sanitizePhMobileNationalInput(value);
      if (value === null) {
        setPhoneInputRejected(true);
        setServerMessage(PH_MOBILE_NATIONAL_INPUT_ERROR);
        return;
      }
      setPhoneInputRejected(false);
    }
    if (serverMessage && (field === 'phone' || !phoneInputRejected)) setServerMessage('');
    setAddress((prev) => {
      if (field === 'region') {
        return { ...prev, region: value, regionCode: regions.find((item) => item.name === value)?.code || '', province: '', provinceCode: '', city: '', municipalityCode: '', barangay: '', submunicipalityCode: '', postalCode: '' };
      }
      if (field === 'province') {
        return { ...prev, province: value, provinceCode: provinces.find((item) => item.name === value)?.code || '', city: '', municipalityCode: '', barangay: '', submunicipalityCode: '', postalCode: '' };
      }
      if (field === 'city') {
        const nextAddress = { ...prev, city: value, municipalityCode: cities.find((item) => item.name === value)?.code || '', barangay: '', submunicipalityCode: '', postalCode: '' };
        return { ...nextAddress, postalCode: getSuggestedPostalCode(nextAddress) };
      }
      return { ...prev, [field]: value, ...(field === 'barangay' ? { submunicipalityCode: barangays.find((item) => item.name === value)?.code || '' } : {}) };
    });
  };
  const handleSubmit = () => {
    if (phoneInputRejected) {
      setServerMessage(PH_MOBILE_NATIONAL_INPUT_ERROR);
      return;
    }
    const normalized = {
      ...address,
      name: address.name.trim(),
      region: address.region.trim(),
      province: address.province.trim(),
      barangay: address.barangay.trim(),
      street: address.street.trim(),
      city: address.city.trim(),
      postalCode: address.postalCode.trim(),
      phone: address.phone.trim()
    };
    const errors = validateAddress(normalized);
    if (errors.length > 0) {
      setServerMessage(errors[0]);
      return;
    }
    
    // Clear messages before submission; onSave will handle backend errors
    setServerMessage('');
    onSave({ ...normalized, phone: canonicalizePhMobile(normalized.phone) });
  };

  return (
    <div className="address-editor-overlay" onClick={onClose}>
      <section
        className="address-editor-dialog"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header className="address-editor-header">
          <div>
            <span className="address-editor-eyebrow">{t('Delivery address')}</span>
            <h2 id={titleId}>{t(title)}</h2>
          </div>
          <button
            type="button"
            className="address-editor-close"
            onClick={onClose}
            disabled={isSaving}
            aria-label={t('Close address form')}
          >
            ×
          </button>
        </header>
        <div className={`address-editor-alert-region${serverMessage ? ' address-editor-alert-region--visible' : ''}`}>
          {serverMessage && (
            <div className="address-editor-error" role="alert">
              <span className="address-editor-error-icon" aria-hidden="true">!</span>
              <div className="address-editor-error-copy">
                <strong>{t('Please check this address')}</strong>
                <span>{t(serverMessage)}</span>
              </div>
              <button
                type="button"
                className="address-editor-error-dismiss"
                onClick={() => { setServerMessage(''); setPhoneInputRejected(false); }}
                aria-label={t('Dismiss address error')}
              >
                ×
              </button>
            </div>
          )}
        </div>
        <div className="address-editor-body">
          <div className="address-editor-field">
            <label htmlFor="address-editor-label">{t('Label')}</label>
            <input
              maxLength={80}
              id="address-editor-label"
              type="text"
              placeholder="Home, Office, Condo"
              value={address.label}
              onChange={(e) => setAddressField('label', e.target.value)}
            />
          </div>
          <div className="address-editor-field">
            <label htmlFor="address-editor-type">{t('Address Type')}</label>
            <SearchableSelect id="address-editor-type" value={address.type} onChange={(e) => setAddressField('type', e.target.value)}>
              <option value="home">{t('Home')}</option>
              <option value="office">{t('Office')}</option>
              <option value="other">{t('Other')}</option>
            </SearchableSelect>
          </div>
          <div className="address-editor-field">
            <label htmlFor="address-editor-name">{t('Recipient Name')} *</label>
            <input
              maxLength={60}
              id="address-editor-name"
              type="text"
              placeholder="Full name"
              value={address.name}
              onChange={(e) => setAddressField('name', e.target.value)}
            />
          </div>
          <div className="address-editor-grid">
            <div className="address-editor-field">
              <label htmlFor="address-editor-region">{t('Region')} *</label>
              <AddressSearchSelect id="address-editor-region" label={t('Region')} value={address.region} placeholder={t('Select Region')} options={regions.map((region) => ({ value: region.name, label: region.name }))} language={language} onChange={(value) => setAddressField('region', value)} />
            </div>
            <div className="address-editor-field">
              <label htmlFor="address-editor-province">{t('Province')} *</label>
              <AddressSearchSelect id="address-editor-province" label={t('Province')} value={address.province} placeholder={t('Select Province')} options={provinces.map((province) => ({ value: province.name, label: province.name }))} disabled={!address.region} language={language} onChange={(value) => setAddressField('province', value)} />
            </div>
          </div>

          <div className="address-editor-grid">
            <div className="address-editor-field">
              <label htmlFor="address-editor-city">{t('City / Municipality')} *</label>
              <AddressSearchSelect id="address-editor-city" label={t('City / Municipality')} value={address.city} placeholder={t('Select City / Municipality')} options={cities.map((city) => ({ value: city.name, label: city.name }))} disabled={!address.province} language={language} onChange={(value) => setAddressField('city', value)} />
            </div>
            <div className="address-editor-field">
              <label htmlFor="address-editor-barangay">{t('Barangay')} *</label>
              <AddressSearchSelect id="address-editor-barangay" label={t('Barangay')} value={address.barangay} placeholder={t('Select Barangay')} options={barangays.map((barangay) => ({ value: barangay.name, label: barangay.name }))} disabled={!address.city} language={language} onChange={(value) => setAddressField('barangay', value)} />
            </div>
          </div>

          <div className="address-editor-field">
            <label htmlFor="address-editor-street">{t('Street Address')} *</label>
            <input
              maxLength={180}
              id="address-editor-street"
              type="text"
              placeholder="House/Block/Lot No., Street"
              value={address.street}
              onChange={(e) => setAddressField('street', e.target.value)}
            />
          </div>
          <div className="address-editor-grid">
            <div className="address-editor-field">
              <label htmlFor="address-editor-zip">{t('ZIP Code')} *</label>
              <input
                id="address-editor-zip"
                type="text"
                placeholder="4-digit ZIP code"
                value={address.postalCode}
                maxLength={4}
                inputMode="numeric"
                autoComplete="postal-code"
                onChange={(e) => setAddressField('postalCode', e.target.value.replace(/\D/g, '').slice(0, 4))}
              />
              {getPostalCodeCoverageHint(address) ? <p className="address-editor-field-hint" role="note">{t(getPostalCodeCoverageHint(address))}</p> : null}
            </div>
            <div className="address-editor-field">
              <label htmlFor="address-editor-phone">{t('Phone Number')} *</label>
              <div className="address-editor-phone-input">
                <span aria-hidden="true">+63</span>
                <input
                  id="address-editor-phone"
                  type="tel"
                  placeholder="9XXXXXXXXX"
                  value={address.phone}
                  autoComplete="tel"
                  maxLength={32}
                  onChange={(e) => setAddressField('phone', e.target.value)}
                />
              </div>
            </div>
          </div>
          <div className="address-editor-default">
            <label>
              <input
                type="checkbox"
                checked={address.isDefault}
                onChange={(e) => setAddressField('isDefault', e.target.checked)}
              />
              {t('Set as default delivery address')}
            </label>
          </div>
        </div>
        <footer className="address-editor-footer">
          <button
            type="button"
            className="address-editor-button address-editor-button--secondary"
            onClick={onClose}
            disabled={isSaving}
          >
            {t('Cancel')}
          </button>
          <button
            type="button"
            className="address-editor-button address-editor-button--primary"
            onClick={handleSubmit}
            disabled={isSaving}
          >
            {isSaving ? t('Saving...') : t(saveLabel)}
          </button>
        </footer>
      </section>
    </div>
  );
}

export default AddAddressModal;
