import {
  EMAIL_DOMAIN_NOT_ALLOWED_MESSAGE,
  validateEmail,
} from '../utils/authValidation';
import { assessPassword } from '../utils/passwordStrength';

test('mobile registration uses active email domains case-insensitively', () => {
  expect(validateEmail('Person@GMAIL.COM', ['gmail.com'])).toBe('');
  expect(validateEmail('person@example.com', ['gmail.com'])).toBe(EMAIL_DOMAIN_NOT_ALLOWED_MESSAGE);
  expect(validateEmail('a..b@gmail.com', ['gmail.com'])).toBe('Enter a valid email address.');
});

test('mobile password assessment rejects account identity and enforces no spaces', () => {
  expect(assessPassword('River.Customer2026!', ['river.customer'])).toMatchObject({
    score: 0, label: 'Weak', error: expect.stringMatching(/username/i),
  });
  expect(assessPassword('PlanetVelvet7DriftCopper#').error).toBe('');
  expect(assessPassword('Planet velvet 7 drift copper#').error).toMatch(/spaces/);
});
