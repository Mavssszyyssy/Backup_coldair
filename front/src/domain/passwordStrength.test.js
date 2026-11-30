import { expect, test } from 'vitest';
import { calculatePasswordStrength, passwordStrengthLabel, validateRegistrationPassword } from './passwordStrength';
import { validateAccountPassword } from './passwordRules';

test('registration password strength never exceeds 100', () => {
  expect(calculatePasswordStrength('CorrectHorseBatteryStaple!29')).toBe(100);
  expect(calculatePasswordStrength('A-very-long-unpredictable-password!2026')).toBeLessThanOrEqual(100);
});

test('registration password labels follow normalized score boundaries', () => {
  expect(passwordStrengthLabel(35)).toBe('Weak');
  expect(passwordStrengthLabel(60)).toBe('Moderate');
  expect(passwordStrengthLabel(80)).toBe('Strong');
  expect(passwordStrengthLabel(100)).toBe('Excellent');
});

test("suggests the missing characters without echoing the entered password", () => {
  expect(validateRegistrationPassword("password123")).toMatch(/uppercase.*symbol/);
  expect(validateAccountPassword("Distinct1")).toMatch(/Add a symbol/);
  expect(validateAccountPassword("Distinct1")).not.toContain("Distinct1");
});
