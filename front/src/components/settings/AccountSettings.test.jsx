import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { apiRequest } from "../../config/api";
import AccountSettings from "./AccountSettings";

vi.mock("../../config/api", () => ({ apiRequest: vi.fn() }));
vi.mock("../security/AccountSecurityManagement", () => ({ default: () => null }));

test("web account deletion stays a request, with an inline error and a pending status after retry", async () => {
  apiRequest.mockResolvedValueOnce({ status: "none", requiresPassword: true });
  const requestDeletion = vi.fn()
    .mockRejectedValueOnce(new Error("Incorrect current password."))
    .mockResolvedValueOnce({ status: "pending" });
  render(<AccountSettings user={{ role: "customer" }} onRequestAccountDeletion={requestDeletion} />);

  fireEvent.click(await screen.findByRole("button", { name: "Request account deletion" }));
  fireEvent.change(screen.getByLabelText("Current Password"), { target: { value: "IncorrectPassword1!" } });
  const submit = screen.getByRole("button", { name: "Send deletion request" });
  expect(submit).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Type DELETE to confirm"), { target: { value: "DELETE" } });
  fireEvent.click(submit);
  expect(await screen.findByRole("alert")).toHaveTextContent("Incorrect current password.");

  fireEvent.change(screen.getByLabelText("Current Password"), { target: { value: "ExamplePassword1!" } });
  fireEvent.click(submit);
  expect(await screen.findByRole("status")).toHaveTextContent("Account deletion request pending Superadmin review.");
  expect(screen.queryByLabelText("Current Password")).toBeNull();
  expect(requestDeletion).toHaveBeenLastCalledWith({ confirmText: "DELETE", password: "ExamplePassword1!" });
});
