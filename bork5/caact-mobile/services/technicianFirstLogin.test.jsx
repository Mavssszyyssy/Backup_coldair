import React from 'react';
import { Alert, Text } from 'react-native';
import * as api from './api';
import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { screen, fireEvent } from '@testing-library/react-native';
import { UserProvider } from '../context/UserContext';
import { CartProvider } from '../context/CartContext';
import AuthLayout from '../app/(auth)/_layout';
import Login from '../app/(auth)/login';
import TechnicianLayout from '../app/technician/_layout';
import TechnicianOobe from '../app/technician/oobe/index';
jest.mock('../services/api', () => ({
  login: jest.fn().mockResolvedValue({ success: false, requiresEmailVerification: true, challengeToken: 'email-challenge', maskedEmail: 'la***@gmail.com' }),
  verifyLoginEmail: jest.fn().mockResolvedValue({ success: true, token: 'fixture-token', user: { id: 'fixture', username: 'tech.cavite.lebron', role: 'technician', isFirstLogin: true, technicianOnboardedAt: null } }),
  resendLoginEmail: jest.fn().mockResolvedValue({ success: true }),
  completeTechnicianOnboarding: jest.fn().mockResolvedValue({ success: true, user: { id: 'fixture', role: 'technician', isFirstLogin: false, technicianOnboardedAt: '2026-09-08' } }),
}));
jest.mock('../services/sessionCache', () => ({ clearOperationalSessionCache: jest.fn().mockResolvedValue() }));
jest.mock('../components/technician/TechnicianBottomNav', () => () => null);
jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn().mockResolvedValue(null), setItem: jest.fn().mockResolvedValue(), removeItem: jest.fn().mockResolvedValue() }));

test('technician verifies sign-in by email, replaces the initial password, and reaches work', async () => {
  await renderRouter({ _layout: () => <UserProvider><CartProvider><Stack /></CartProvider></UserProvider>,
    '(auth)/_layout': AuthLayout, '(auth)/sign-in': Login,
    'technician/_layout': TechnicianLayout, 'technician/oobe/index': TechnicianOobe,
    'technician/home': () => <Text>Technician home fixture</Text>,
  }, { initialUrl: '/sign-in' });
  await screen.findByPlaceholderText('Email address or username');
  await fireEvent.changeText(screen.getByPlaceholderText('Email address or username'), 'tech.cavite.lebron');
  await fireEvent.changeText(screen.getByDisplayValue(''), 'fixture-password');
  await fireEvent.press(screen.getByText('Sign In'));
  await fireEvent.changeText(await screen.findByPlaceholderText('000000'), '123456');
  await fireEvent.press(screen.getByText('Verify and Sign In'));
  await screen.findByText('Technician Setup');
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  expect(screen.queryByText(/Spaces and dashes are accepted/)).toBeNull();
  expect(screen.getByLabelText('Contact Number').props.maxLength).toBe(32);
  await fireEvent.changeText(screen.getByLabelText('Contact Number'), '+63 912 345 6789');
  expect(screen.getByLabelText('Contact Number').props.value).toBe('09123456789');
  await fireEvent.changeText(screen.getByLabelText('Contact Number'), '091234567890');
  expect(screen.getByLabelText('Contact Number').props.value).toBe('09123456789');
  await fireEvent.changeText(screen.getByLabelText('New Password'), 'lowercase123.');
  await fireEvent.changeText(screen.getByLabelText('Confirm Password'), 'lowercase123.');
  await fireEvent.press(screen.getByText('Save and Continue'));
  expect(alert).toHaveBeenCalledWith('Check your details', expect.stringContaining('uppercase'));
  expect(api.completeTechnicianOnboarding).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText('New Password'), 'é'.repeat(37));
  await fireEvent.press(screen.getByText('Save and Continue'));
  expect(alert).toHaveBeenCalledWith('Check your details', expect.stringContaining('72 bytes'));
  expect(api.completeTechnicianOnboarding).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText('New Password'), 'Planet velvet 7 drift copper#');
  await fireEvent.press(screen.getByText('Save and Continue'));
  expect(alert).toHaveBeenCalledWith('Password mismatch', expect.any(String));
  expect(api.completeTechnicianOnboarding).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText('Confirm Password'), 'Planet velvet 7 drift copper#');
  api.completeTechnicianOnboarding.mockRejectedValueOnce(new Error('Connection interrupted'));
  await fireEvent.press(screen.getByText('Save and Continue'));
  expect(alert).toHaveBeenCalledWith('Setup not completed', 'Connection interrupted');
  expect(screen.getByLabelText('New Password').props.value).toBe('Planet velvet 7 drift copper#');
  expect(screen.queryByText('Technician home fixture')).toBeNull();
  await fireEvent.press(screen.getByText('Save and Continue'));
  await screen.findByText('Technician home fixture');
  expect(api.completeTechnicianOnboarding).toHaveBeenCalledWith('fixture-token', { phone: '09123456789', newPassword: 'Planet velvet 7 drift copper#' });
  alert.mockRestore();
}, 15000); // Multiple navigation and failed-save steps need more than the unit-test default.
