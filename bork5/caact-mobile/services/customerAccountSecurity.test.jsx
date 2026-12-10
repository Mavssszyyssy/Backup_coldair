import React from "react";
import { Alert, BackHandler } from "react-native";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import CustomerSettingsScreen from "../app/customer/settings";
import { translateText } from "./interfaceI18n";

const mockChangePassword = jest.fn();
const mockUpdateAccount = jest.fn();
const mockSaveAddress = jest.fn();
const mockLanguageUpdate = jest.fn();
const mockLogout = jest.fn();
const mockReadDeletion = jest.fn();
const mockRequestDeletion = jest.fn();
const mockConfirmAction = jest.fn();
const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockPreventRemove = jest.fn();
let mockParams;
const mockCustomer = {
  id: "customer-fixture",
  role: "customer",
  name_first: "Pat",
  name_last: "Customer",
  alias: "pat.customer",
  email: "pat@example.com",
  addresses: [],
};

jest.mock("expo-router", () => ({
  useRouter: () => ({ replace: mockReplace, push: mockPush, setParams: jest.fn() }),
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (callback) => require("react").useEffect(callback, [callback]),
  usePreventRemove: (...args) => mockPreventRemove(...args),
}));
jest.mock("../context/UserContext", () => ({
  useUserContext: () => ({
    current: mockCustomer,
    token: "test-session",
    logout: mockLogout,
    updateMyAccount: mockUpdateAccount,
    changeMyPassword: mockChangePassword,
    readMyDeletionRequest: mockReadDeletion,
    requestMyAccountDeletion: mockRequestDeletion,
    saveDeliveryAddress: mockSaveAddress,
    deleteDeliveryAddress: jest.fn(),
    updateLanguage: mockLanguageUpdate,
  }),
}));
jest.mock('../utils/confirmAction', () => ({ confirmAction: (...args) => mockConfirmAction(...args) }));
jest.mock("../components/customer/CustomerScreen", () => ({ children, stickyAction, onBack }) => {
  const { Pressable, Text } = require("react-native");
  return <>{onBack && <Pressable onPress={onBack}><Text>Back</Text></Pressable>}{children}{stickyAction}</>;
});
jest.mock("./philippineAddressService", () => ({
  getPhilippineRegions: jest.fn().mockResolvedValue([]),
  getProvincesByRegion: jest.fn().mockResolvedValue([]),
  getLocalitiesByProvince: jest.fn().mockResolvedValue([]),
  getBarangaysByLocality: jest.fn().mockResolvedValue([]),
  resolvePhilippineAddressSelection: jest.fn().mockResolvedValue({}),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockCustomer.addresses = [];
  mockCustomer.phone = "09123456789";
  mockChangePassword.mockResolvedValue({ success: true });
  mockReadDeletion.mockResolvedValue({ status: "none", requiresPassword: true });
  mockLanguageUpdate.mockResolvedValue({ success: true });
});

test("the customer can request deletion from mobile settings and stays signed in", async () => {
  mockRequestDeletion.mockResolvedValue({ status: "pending" });
  await render(<CustomerSettingsScreen />);
  await fireEvent.press(await screen.findByRole("button", { name: "Request account deletion" }));
  const send = screen.getByRole("button", { name: "Send deletion request" });
  expect(send.props.accessibilityState.disabled).toBe(true);
  await fireEvent.changeText(screen.getByLabelText("Current Password"), "ExamplePassword1!");
  await fireEvent.changeText(screen.getByLabelText("Type DELETE to confirm"), "DELETE");
  await fireEvent.press(send);
  expect(await screen.findByText("Account deletion request pending Superadmin review.")).toBeTruthy();
  expect(mockRequestDeletion).toHaveBeenCalledWith({ password: "ExamplePassword1!", confirmText: "DELETE" });
  expect(mockLogout).not.toHaveBeenCalled();
}, 10000);

test("customer language selection shows a brief confirmation in the selected language", async () => {
  await render(<CustomerSettingsScreen />);
  await fireEvent.press(screen.getByRole("radio", { name: "Filipino" }));
  expect(await screen.findByText("Matagumpay na napalitan ang wika.")).toBeTruthy();
  expect(mockLanguageUpdate).toHaveBeenCalledWith("Filipino");
});

test("saved address count and eight-address cap leave existing addresses editable", async () => {
  mockCustomer.addresses = Array.from({ length: 8 }, (_, index) => ({
    _id: `address-${index}`, label: `Address ${index + 1}`, name: "Maria Santos",
    phone: "09123456789", street: "Main Street", barangay: "Bago Bantay",
    city: "Quezon City", province: "Metro Manila", region: "NCR", postalCode: "1105",
    isDefault: index === 0,
  }));
  await render(<CustomerSettingsScreen />);
  expect(screen.getByText("8 of 8 saved addresses")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Add another address" }).props.accessibilityState.disabled).toBe(true);
  expect(screen.getByText(/Edit or delete one to add another/)).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Address 2" }));
  expect(screen.getByRole("button", { name: "Save Address" })).toBeTruthy();
}, 10000);

test("the checkout edit link opens the selected address and preserves its recipient phone", async () => {
  mockCustomer.addresses = [{
    _id: "recipient-address", name: "Maria Santos", phone: "+63 918-234-5678",
    street: "Main Street", barangay: "Molino I", city: "Bacoor", province: "Cavite",
    region: "CALABARZON", regionCode: "04", provinceCode: "0421", municipalityCode: "042103000",
    postalCode: "4102",
  }];
  mockParams = { editAddress: "recipient-address" };
  await render(<CustomerSettingsScreen />);
  expect(screen.getByLabelText("Mobile number").props.value).toBe("9182345678");
  expect(screen.getByLabelText("Mobile number").props.accessibilityHint).toMatch(/\+63 country code is fixed/i);
  expect(screen.getByRole("button", { name: "Save Address" })).toBeTruthy();
});

test("customer profile rejects invalid fields without claiming they were saved", async () => {
  await render(<CustomerSettingsScreen />);
  await fireEvent.press(screen.getByRole("button", { name: "Edit" }));
  expect(screen.getByLabelText("First name").props.maxLength).toBe(20);
  expect(screen.getByLabelText("Last name").props.maxLength).toBe(20);
  await fireEvent.changeText(screen.getByLabelText("First name"), "123");
  await fireEvent.changeText(screen.getByLabelText("Username"), "a");
  await fireEvent.press(screen.getByRole("button", { name: "Save Changes" }));
  expect(mockUpdateAccount).not.toHaveBeenCalled();
  expect(screen.getByText(/Username must be 3-30/)).toBeTruthy();
  expect(screen.queryByText("Saved Changes")).toBeNull();
});

test("customer profile rejects a spaced username without silently changing it", async () => {
  await render(<CustomerSettingsScreen />);
  await fireEvent.press(screen.getByRole("button", { name: "Edit" }));
  const username = screen.getByLabelText("Username");
  await fireEvent.changeText(username, "pat customer");
  await fireEvent.press(screen.getByRole("button", { name: "Save Changes" }));
  expect(username.props.value).toBe("pat customer");
  expect(screen.getByText(/Username must be 3-30/)).toBeTruthy();
  expect(mockUpdateAccount).not.toHaveBeenCalled();
});

test("account success notice disappears automatically after saving", async () => {
  mockUpdateAccount.mockResolvedValue({ success: true });
  await render(<CustomerSettingsScreen />);
  await fireEvent.press(screen.getByRole("button", { name: "Edit" }));
  await fireEvent.press(screen.getByRole("button", { name: "Save Changes" }));
  expect(await screen.findByText("Saved Changes")).toBeTruthy();
  await waitFor(() => expect(screen.queryByText("Saved Changes")).toBeNull(), { timeout: 6000 });
  expect(mockUpdateAccount).toHaveBeenCalledTimes(1);
}, 10000);

test("customer profile guards the back button, Android hardware back and native navigation", async () => {
  const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  const backHandler = jest.spyOn(BackHandler, "addEventListener");
  try {
    await render(<CustomerSettingsScreen />);
    await fireEvent.press(screen.getByRole("button", { name: "Edit" }));
    await fireEvent.press(screen.getByText("Back"));
    expect(alert).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("button", { name: "Edit" }));
    await fireEvent.changeText(screen.getByLabelText("First name"), "Draft");
    await act(() => { expect(backHandler.mock.calls.at(-1)[1]()).toBe(true); });
    const buttons = alert.mock.calls.at(-1)[2];
    expect(buttons.map(({ text }) => text)).toEqual(["Keep Editing", "Discard"]);
    await fireEvent.press(screen.getByText("Back"));
    expect(alert).toHaveBeenCalledTimes(1);
    await act(() => buttons[0].onPress());
    expect(screen.getByLabelText("First name").props.value).toBe("Draft");
    const [blocked, onRemove] = mockPreventRemove.mock.calls.at(-1);
    const repeat = jest.fn();
    expect(blocked).toBe(true);
    await act(() => onRemove({ repeat }));
    expect(repeat).not.toHaveBeenCalled();
    await act(() => alert.mock.calls.at(-1)[2][1].onPress());
    expect(repeat).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole("button", { name: "Edit" }));
    expect(screen.getByLabelText("First name").props.value).toBe("Pat");
    expect(mockUpdateAccount).not.toHaveBeenCalled();
  } finally {
    backHandler.mockRestore();
    alert.mockRestore();
  }
});

test("address edits validate the recipient and save the changed street to the same address", async () => {
  mockCustomer.addresses = [{
    _id: "address-1", label: "Home", name: "Maria Santos", phone: "09123456789",
    region: "NCR", regionCode: "130000000", province: "Metro Manila", provinceCode: "133900000",
    city: "Quezon City", municipalityCode: "137404000", barangay: "Bago Bantay",
    submunicipalityCode: "137404001", street: "Old Street", postalCode: "1105", isDefault: true,
  }];
  mockSaveAddress.mockResolvedValue({ success: true });
  await render(<CustomerSettingsScreen />);
  await fireEvent.press(screen.getByRole("button", { name: "Home · Default" }));
  await fireEvent.changeText(screen.getByLabelText("Recipient name"), "12345");
  await fireEvent.press(screen.getByRole("button", { name: "Save Address" }));
  expect(mockSaveAddress).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText("Recipient name"), "Maria Santos");
  await fireEvent.changeText(screen.getByLabelText("Street address"), "New Street");
  await fireEvent.press(screen.getByRole("button", { name: "Save Address" }));
  await waitFor(() => expect(mockSaveAddress).toHaveBeenCalledWith(expect.objectContaining({ name: "Maria Santos", street: "New Street" }), "address-1"));
  expect(await screen.findByText("Delivery address updated and branch refreshed.")).toBeTruthy();
});

test("customer mobile changes a password with current-password verification", async () => {
  await render(<CustomerSettingsScreen />);
  await fireEvent.press(screen.getByRole("button", { name: "Reset Password" }));
  await fireEvent.changeText(screen.getByLabelText("Current Password"), "OldPass123!");
  await fireEvent.changeText(screen.getByLabelText("New Password"), "PlanetVelvet7DriftCopper#");
  await fireEvent.changeText(screen.getByLabelText("Confirm New Password"), "PlanetVelvet7DriftCopper#");
  await fireEvent.press(screen.getByRole("button", { name: "Reset Password" }));
  await waitFor(() => expect(mockChangePassword).toHaveBeenCalledWith({ currentPassword: "OldPass123!", newPassword: "PlanetVelvet7DriftCopper#" }));
  expect(await screen.findByText("Password changed successfully.")).toBeTruthy();
});

test("Account keeps password reset actionable and places Language in Preferences without the email-code row", async () => {
  await render(<CustomerSettingsScreen />);
  expect(screen.getByText("Personal details")).toBeTruthy();
  expect(screen.getByText("Password & sign-in")).toBeTruthy();
  expect(screen.queryByText("Email code at sign-in")).toBeNull();
  expect(screen.queryByText(/may be asked for a one-time code sent to your email/i)).toBeNull();
  expect(screen.queryByText(/learn how email codes/i)).toBeNull();
  expect(screen.queryByText("Email Sign-in Verification")).toBeNull();
  expect(screen.getAllByRole("header").map((node) => node.props.children)).toEqual([
    "Personal details", "Delivery Addresses", "Password & sign-in", "Account deletion", "Preferences", "Help & Support", "Session",
  ]);
  expect(screen.getByLabelText("Language").props.accessibilityRole).toBe("radiogroup");
  expect(screen.getByRole("radio", { name: "English" }).props.accessibilityState.checked).toBe(true);
  expect(screen.getByRole("radio", { name: "Filipino" }).props.accessibilityState.checked).toBe(false);
  expect(translateText("Preferences", "Filipino")).toBe("Mga Kagustuhan");
  await fireEvent.press(screen.getByRole("button", { name: "Reset Password" }));
  expect(screen.getByLabelText("Current Password")).toBeTruthy();
  expect(translateText("Password & sign-in", "Filipino")).toBe("Password at pag-sign in");
});

test("customer Account menu omits the assistant while keeping FAQs available", async () => {
  await render(<CustomerSettingsScreen />);
  expect(screen.queryByRole("button", { name: "AEROPULSE Assistant" })).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Frequently Asked Questions" }));
  expect(mockPush).toHaveBeenCalledWith("/customer/faq");
});

test('customer sign out follows Help and requires confirmation before ending the session', async () => {
  mockLogout.mockResolvedValue(undefined);
  await render(<CustomerSettingsScreen />);
  const help = screen.getByRole('button', { name: 'Frequently Asked Questions' });
  const signOut = screen.getByRole('button', { name: 'Sign out' });
  const buttons = screen.getAllByRole('button');
  expect(buttons.indexOf(signOut)).toBeGreaterThan(buttons.indexOf(help));
  await fireEvent.press(signOut);
  expect(mockConfirmAction).toHaveBeenCalledWith(expect.objectContaining({
    title: 'Sign out?', confirmText: 'Sign out', destructive: true, onConfirm: expect.any(Function),
  }));
  expect(mockLogout).not.toHaveBeenCalled();
  await mockConfirmAction.mock.calls.at(-1)[0].onConfirm();
  expect(mockLogout).toHaveBeenCalledTimes(1);
  expect(mockReplace).toHaveBeenCalledWith('/sign-in');
});
