import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import SignUpStep0 from "../app/(auth)/sign-up/step/0";
import SignUpStep1 from "../app/(auth)/sign-up/step/1";
import SignUpStep2 from "../app/(auth)/sign-up/step/2";
import SignUpStep3 from "../app/(auth)/sign-up/step/3";
import { RegistrationDraftProvider, useRegistrationDraft } from "../context/RegistrationDraftContext";
import { LEGAL_DOCUMENTS, LEGAL_VERSION } from "./legalConsent";

const mockRequest = jest.fn();
const mockVerify = jest.fn();
const mockRegister = jest.fn();
const mockAlias = jest.fn();
const mockPush = jest.fn();
const mockReplace = jest.fn();

jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush, replace: mockReplace, back: jest.fn() }) }));
jest.mock("../context/UserContext", () => ({ useUserContext: () => ({ register: mockRegister }) }));
jest.mock("./api", () => ({
  requestVerificationOtp: (...args) => mockRequest(...args),
  verifyRegistrationOtp: (...args) => mockVerify(...args),
  checkAliasAvailability: (...args) => mockAlias(...args),
  getEmailDomainPolicy: () => Promise.resolve({ success: true, activeDomains: null }),
}));
jest.mock("./philippineAddressService", () => ({
  getPhilippineRegions: () => Promise.resolve([{ name: "CALABARZON", code: "04" }]),
  getProvincesByRegion: () => Promise.resolve([{ name: "Cavite", code: "0421" }]),
  getLocalitiesByProvince: () => Promise.resolve([{ name: "Bacoor", code: "042103000" }]),
  getBarangaysByLocality: () => Promise.resolve([{ name: "Molino I", code: "042103001" }]),
}));

let updateDraftForTest;
function DraftCapture() {
  updateDraftForTest = useRegistrationDraft().updateDraft;
  return null;
}

const renderStep = (Screen) => render(
  <SafeAreaProvider initialMetrics={{
    frame: { x: 0, y: 0, width: 390, height: 844 },
    insets: { top: 47, left: 0, right: 0, bottom: 34 },
  }}>
    <RegistrationDraftProvider>
      <DraftCapture />
      <Screen />
    </RegistrationDraftProvider>
  </SafeAreaProvider>,
);

beforeEach(() => {
  jest.clearAllMocks();
  mockAlias.mockResolvedValue({ success: true, available: true });
  mockRequest.mockResolvedValue({ success: true });
  mockVerify.mockResolvedValue({ success: true, registrationVerificationToken: "email-proof" });
  mockRegister.mockResolvedValue({ success: true });
});

test("legal consent is required before advancing to email verification", async () => {
  const view = await renderStep(SignUpStep0);
  await fireEvent.press(view.getByText("Continue to email verification"));
  expect(mockPush).not.toHaveBeenCalled();
  for (const doc of LEGAL_DOCUMENTS) await fireEvent.press(view.getByLabelText(doc.action));
  await fireEvent.press(view.getByText("Continue to email verification"));
  expect(mockPush).toHaveBeenCalledWith("/sign-up/step/1");
});

test("email is verified before account details; changing it invalidates the proof", async () => {
  const view = await renderStep(SignUpStep1);
  await act(async () => updateDraftForTest({ legalConsent: { app: true, service: true, warranty: true, privacy: true } }));
  await fireEvent.changeText(view.getByPlaceholderText("you@example.com"), "customer@example.com");
  await fireEvent.press(view.getByText("Send Verification Code"));
  await waitFor(() => expect(mockRequest).toHaveBeenCalledWith(expect.objectContaining({ action: "register_email", channel: "email", email: "customer@example.com", phone: "" })));
  await fireEvent.changeText(view.getByPlaceholderText("Enter 6-digit code"), "123456");
  await fireEvent.press(view.getByText("Continue to account details"));
  await waitFor(() => expect(mockVerify).toHaveBeenCalledWith(expect.objectContaining({ email: "customer@example.com", code: "123456" })));
  expect(mockPush).toHaveBeenCalledWith("/sign-up/step/2");
  await fireEvent.changeText(view.getByPlaceholderText("you@example.com"), "new@example.com");
  await fireEvent.press(view.getByText("Continue to account details"));
  expect(mockPush).toHaveBeenCalledTimes(1);
});

test("profile requires verified email and never infers staff role from email", async () => {
  const view = await renderStep(SignUpStep2);
  await fireEvent.press(view.getByText("Continue to delivery address"));
  expect(mockReplace).toHaveBeenCalledWith("/sign-up/step/0");
  await act(async () => updateDraftForTest({
    legalConsent: { app: true, service: true, warranty: true, privacy: true },
    email: "superadmin@example.com", emailVerified: true, registrationVerificationToken: "proof",
  }));
  expect(view.getByPlaceholderText("First name").props.maxLength).toBe(20);
  expect(view.getByPlaceholderText("Last name").props.maxLength).toBe(20);
  await fireEvent.changeText(view.getByPlaceholderText("First name"), "Ana");
  await fireEvent.changeText(view.getByPlaceholderText("Last name"), "Santos");
  await fireEvent.changeText(view.getByLabelText("Username"), "customer.alias");
  await fireEvent.changeText(view.getByLabelText("Password"), "customer.alias2026!");
  await fireEvent.changeText(view.getByLabelText("Confirm Password"), "customer.alias2026!");
  await fireEvent.press(view.getByText("Continue to delivery address"));
  expect(view.getByText(/unrelated to your username/i)).toBeTruthy();
  expect(mockPush).not.toHaveBeenCalled();
  await fireEvent.changeText(view.getByLabelText("Password"), "f9Qp4rmA");
  await fireEvent.changeText(view.getByLabelText("Confirm Password"), "f9Qp4rmA");
  expect(view.getByText("Add a symbol such as !, @, or #.")).toBeTruthy();
  await fireEvent.press(view.getByText("Continue to delivery address"));
  expect(mockPush).not.toHaveBeenCalled();
  await fireEvent.changeText(view.getByLabelText("Password"), "f9#Qp4$m");
  await fireEvent.changeText(view.getByLabelText("Confirm Password"), "f9#Qp4$m");
  await fireEvent.press(view.getByText("Continue to delivery address"));
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/sign-up/step/3"));
  expect(view.queryByText(/Role detected/)).toBeNull();
});

test("profile preserves and rejects a spaced username instead of silently removing spaces", async () => {
  const view = await renderStep(SignUpStep2);
  await act(async () => updateDraftForTest({
    legalConsent: { app: true, service: true, warranty: true, privacy: true },
    email: "customer@example.com", emailVerified: true, registrationVerificationToken: "proof",
  }));
  await fireEvent.changeText(view.getByPlaceholderText("First name"), "Ana");
  await fireEvent.changeText(view.getByPlaceholderText("Last name"), "Santos");
  await fireEvent.changeText(view.getByLabelText("Username"), "customer alias");
  await fireEvent.changeText(view.getByLabelText("Password"), "PlanetVelvet7DriftCopper#");
  await fireEvent.changeText(view.getByLabelText("Confirm Password"), "PlanetVelvet7DriftCopper#");
  await fireEvent.press(view.getByText("Continue to delivery address"));
  expect(view.getByLabelText("Username").props.value).toBe("customer alias");
  expect(view.getByText("Username may only use letters, numbers, dot, underscore, and hyphen.")).toBeTruthy();
  expect(mockAlias).not.toHaveBeenCalled();
  expect(mockPush).not.toHaveBeenCalled();
});

test("profile name rejects digits and unsupported characters before account creation", async () => {
  const view = await renderStep(SignUpStep2);
  await act(async () => updateDraftForTest({
    legalConsent: { app: true, service: true, warranty: true, privacy: true },
    email: "customer@example.com", emailVerified: true, registrationVerificationToken: "proof",
  }));
  await fireEvent.changeText(view.getByPlaceholderText("First name"), "Ana123");
  await fireEvent.changeText(view.getByPlaceholderText("Last name"), "Santos");
  await fireEvent.changeText(view.getByLabelText("Username"), "ana.santos");
  await fireEvent.changeText(view.getByLabelText("Password"), "PlanetVelvet7DriftCopper#");
  await fireEvent.changeText(view.getByLabelText("Confirm Password"), "PlanetVelvet7DriftCopper#");
  await fireEvent.press(view.getByText("Continue to delivery address"));
  expect(view.getByText(/First name cannot contain numbers/i)).toBeTruthy();
  expect(mockPush).not.toHaveBeenCalled();

  await fireEvent.changeText(view.getByPlaceholderText("First name"), "Ana 😀");
  expect(view.getByPlaceholderText("First name").props.value).toBe("Ana123");
  expect(view.getByText("Emojis and unsupported characters are not allowed here.")).toBeTruthy();
  expect(mockPush).not.toHaveBeenCalled();
});

test("optional address can be skipped and registration keeps legal and email proof", async () => {
  const view = await renderStep(SignUpStep3);
  await act(async () => updateDraftForTest({
    legalConsent: { app: true, service: true, warranty: true, privacy: true },
    email: "customer@example.com", emailVerified: true, registrationVerificationToken: "email-proof",
    name_first: "Ana", name_last: "Santos", alias: "test.customer", password: "PlanetVelvet7DriftCopper#",
  }));
  await fireEvent.press(view.getByText("Skip for now"));
  await waitFor(() => expect(mockRegister).toHaveBeenCalledWith(expect.objectContaining({
    role: "customer", contact_method: "email", locations: [],
    registrationVerificationToken: "email-proof",
    legalConsent: { app: true, service: true, warranty: true, privacy: true, version: LEGAL_VERSION },
  })));
  expect(mockReplace).toHaveBeenCalledWith({ pathname: "/customer/oobe", params: { registered: "1" } });
});

test("only the selected address action shows progress during registration", async () => {
  let finishRegistration;
  mockRegister.mockImplementationOnce(() => new Promise((resolve) => { finishRegistration = resolve; }));
  const view = await renderStep(SignUpStep3);
  await act(async () => updateDraftForTest({
    legalConsent: { app: true, service: true, warranty: true, privacy: true },
    email: "customer@example.com", emailVerified: true, registrationVerificationToken: "email-proof",
    name_first: "Ana", name_last: "Santos", alias: "test.customer", password: "PlanetVelvet7DriftCopper#",
  }));
  fireEvent.press(view.getByText("Skip for now"));
  await waitFor(() => expect(view.getByText("Creating account...")).toBeTruthy());
  expect(view.getByText("Save Location")).toBeTruthy();
  expect(view.getByLabelText("Save Location").props.accessibilityState.disabled).toBe(true);
  await act(async () => finishRegistration({ success: true }));
  expect(mockReplace).toHaveBeenCalledWith({ pathname: "/customer/oobe", params: { registered: "1" } });
});

test("creating with an address requires complete location fields", async () => {
  const view = await renderStep(SignUpStep3);
  await act(async () => updateDraftForTest({
    legalConsent: { app: true, service: true, warranty: true, privacy: true },
    email: "customer@example.com", emailVerified: true, registrationVerificationToken: "email-proof",
    name_first: "Ana", name_last: "Santos", alias: "test.customer", password: "PlanetVelvet7DriftCopper#",
  }));
  await fireEvent.press(view.getByText("Save Location"));
  expect(mockRegister).not.toHaveBeenCalled();
  expect(view.getByText("Region is required.")).toBeTruthy();
});

test("a signup delivery address requires a mobile number and submits a canonical delivery contact", async () => {
  const view = await renderStep(SignUpStep3);
  await act(async () => updateDraftForTest({
    legalConsent: { app: true, service: true, warranty: true, privacy: true },
    email: "customer@example.com", emailVerified: true, registrationVerificationToken: "email-proof",
    name_first: "Ana", name_last: "Santos", alias: "test.customer", password: "PlanetVelvet7DriftCopper#",
  }));
  for (const [placeholder, option] of [
    ["Select region", "CALABARZON"], ["Select province", "Cavite"],
    ["City or municipality", "Bacoor"], ["Barangay or district", "Molino I"],
  ]) {
    await fireEvent.press(view.getAllByText(placeholder).at(-1));
    await fireEvent.press(await view.findByText(option));
  }
  await fireEvent.changeText(view.getByPlaceholderText("Street name"), "539 Test Street");
  await fireEvent.press(view.getByText("Save Location"));
  expect(view.getByText("Phone number is required.")).toBeTruthy();
  expect(mockRegister).not.toHaveBeenCalled();
  await fireEvent.changeText(view.getByLabelText("Delivery mobile number"), "+63 912-345-6789");
  await fireEvent.changeText(view.getByLabelText("ZIP code"), "4102");
  await fireEvent.press(view.getByText("Save Location"));
  await waitFor(() => expect(mockRegister).toHaveBeenCalledWith(expect.objectContaining({
    phone: "",
    locations: [expect.objectContaining({ address: expect.objectContaining({
      city: "Bacoor", phone: "09123456789", postalCode: "4102",
    }) })],
  })));
});
