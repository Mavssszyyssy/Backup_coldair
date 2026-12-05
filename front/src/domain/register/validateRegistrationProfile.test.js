import { expect, test } from "vitest";
import { validatePersonName } from "../personNameValidation";
import { validateProfileAndSecurityStep } from "./validateRegistrationProfile";

test("registration usernames reject spaces and follow the API's 6-30 character limits", () => {
  const base = {
    firstName: "Ana", lastName: "Santos", email: "customer@example.com",
    password: "PlanetVelvet7DriftCopper#", confirmPassword: "PlanetVelvet7DriftCopper#",
  };
  expect(validateProfileAndSecurityStep({ ...base, alias: "   " }).errors.alias).toMatch(/letters, numbers/);
  expect(validateProfileAndSecurityStep({ ...base, alias: "A".repeat(31) }).errors.alias).toBe("Alias must not exceed 30 characters");
  expect(validateProfileAndSecurityStep({ ...base, alias: "customer.alias" }).errors.alias).toBeUndefined();
});

test("web name validation matches accepted person-name rules", () => {
  expect(validatePersonName("Dela Cruz", "Last name")).toBe("");
  expect(validatePersonName("O'Neill", "Last name")).toBe("");
  expect(validatePersonName("María", "First name")).toBe("");
  expect(validatePersonName("hhhhhhhhhhhhhhhhhhhh", "First name")).toMatch(/repeated/i);
  expect(validatePersonName("Patrickjhhhhhsa", "First name")).toMatch(/repeated/i);
  for (const label of ["First name", "Last name"]) {
    expect(validatePersonName("Alexandra-Maria-Lynne", label)).toMatch(/2–20/i);
    expect(validatePersonName("Alexandra-Maria-Lynn", label)).toBe("");
  }
  expect(validatePersonName("Test Test Test", "First name")).toMatch(/repeated words/);
  expect(validatePersonName("Test Name Test Name", "First name")).toMatch(/repeated words/);
});
