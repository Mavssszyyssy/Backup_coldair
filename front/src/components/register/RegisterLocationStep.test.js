import { render, screen, fireEvent } from '@testing-library/react';
import { it, expect, vi } from 'vitest';
import RegisterLocationStep from './RegisterLocationStep';

vi.mock('../../domain/location/psgcAddressService', () => ({
  psgcRegions: async () => [{ name: 'National Capital Region (NCR)', code: '130000000' }],
  psgcProvinces: async () => [{ name: 'Metro Manila', code: 'region:130000000' }],
  psgcLocalities: async () => [{ name: 'City of Parañaque', code: '137604000' }],
  psgcBarangays: async () => [{ name: 'Santo Niño', code: '137604005' }],
}));

const selectLocationOption = async (label, searchLabel, option) => {
  const trigger = screen.getByRole('button', { name: new RegExp(`^${label}:`) });
  trigger.getBoundingClientRect = () => ({ top: 100, bottom: 140, left: 24, right: 344, width: 320, height: 40 });
  fireEvent.click(trigger);
  fireEvent.change(screen.getByRole('searchbox', { name: searchLabel }), { target: { value: option } });
  fireEvent.click(await screen.findByRole('option', { name: option }));
};

it('uses manual location entry and supports skipping without GPS', () => {
  const onNext = vi.fn();
  render(<RegisterLocationStep formData={{ locations: [] }} onFieldChange={vi.fn()} onNext={onNext} onBack={vi.fn()} />);
  expect(screen.queryByText(/sync position|gps auto-capture|facility hub/i)).not.toBeInTheDocument();
  expect(screen.getByPlaceholderText('House No., Building, Street')).not.toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: /skip for now/i }));
  expect(onNext).toHaveBeenCalledOnce();
});

it('validates and saves a manually entered location with directory codes', async () => {
  const onFieldChange = vi.fn();
  render(<RegisterLocationStep formData={{ locations: [] }} onFieldChange={onFieldChange} onNext={vi.fn()} onBack={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: /^save location$/i }));
  const alert = screen.getByRole('alert');
  expect(alert).toHaveClass('persistent-error-notice');
  expect(alert).toHaveTextContent('Complete the region, province, city, barangay, and street address.');
  const choices = ['National Capital Region (NCR)', 'Metro Manila', 'City of Parañaque', 'Santo Niño'];
  const fields = [
    ['Region', 'Search region'],
    ['Province', 'Search province'],
    ['City / Municipality', 'Search city / municipality'],
    ['Barangay', 'Search barangay'],
  ];
  for (const [index, name] of choices.entries()) {
    await selectLocationOption(fields[index][0], fields[index][1], name);
  }
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  fireEvent.change(screen.getByPlaceholderText('House No., Building, Street'), { target: { value: '539 Test Street' } });
  fireEvent.click(screen.getByRole('button', { name: /^save location$/i }));
  expect(screen.getByRole('alert')).toHaveTextContent('Phone number is required.');
  const phone = screen.getByLabelText('Delivery mobile number');
  fireEvent.change(phone, { target: { value: 'abc09123456789' } });
  expect(phone).toHaveValue('');
  expect(screen.getAllByText(/10 digits after the fixed \+63; letters are not allowed/i).length).toBeGreaterThan(0);
  fireEvent.click(screen.getByRole('button', { name: /^save location$/i }));
  expect(screen.getAllByText(/10 digits after the fixed \+63; letters are not allowed/i).length).toBeGreaterThan(0);
  expect(onFieldChange).not.toHaveBeenCalled();
  expect(screen.getByText('+63')).toBeInTheDocument();
  fireEvent.change(phone, { target: { value: '+63 912-345-6789' } });
  fireEvent.change(phone, { target: { value: 'abc09123456789' } });
  fireEvent.click(screen.getByRole('button', { name: /^save location$/i }));
  expect(screen.getAllByText(/10 digits after the fixed \+63; letters are not allowed/i).length).toBeGreaterThan(0);
  expect(onFieldChange).not.toHaveBeenCalled();
  fireEvent.change(phone, { target: { value: '+63 912-345-6789' } });
  fireEvent.change(screen.getByLabelText('ZIP Code'), { target: { value: '1700' } });
  fireEvent.click(screen.getByRole('button', { name: /^save location$/i }));
  expect(onFieldChange).toHaveBeenCalledWith('locations', [expect.objectContaining({
    source: 'manual',
    address: {
      region: choices[0], regionCode: '130000000',
      province: choices[1], provinceCode: 'region:130000000',
      city: choices[2], municipalityCode: '137604000',
      barangay: choices[3], submunicipalityCode: '137604005',
      street: '539 Test Street', phone: '09123456789', postalCode: '1700',
    },
    coordinates: expect.objectContaining({ latitude: null, longitude: null }),
  })]);
});

it('localizes location actions without translating entered address data', () => {
  const onNext = vi.fn();
  render(<RegisterLocationStep currentLanguage="Filipino" formData={{ locations: [] }} onFieldChange={vi.fn()} onNext={onNext} onBack={vi.fn()} />);
  expect(screen.getByText('Magdagdag ng delivery address ngayon, o laktawan muna at idagdag ito sa ibang pagkakataon.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /laktawan muna/i }));
  expect(onNext).toHaveBeenCalledOnce();
});
