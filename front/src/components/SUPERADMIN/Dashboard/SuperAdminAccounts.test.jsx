import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, test, vi } from "vitest";
import { apiRequest } from "../../../config/api";
import { useUser } from "../../../context/UserContext";
import { confirmDialog } from "../../../utils/dialog";
import SuperAdminDashboard from "./SuperAdminDashboard";

vi.mock("../Common/SuperAdminLayout", () => ({ default: ({ children }) => <div>{children}</div> }));
vi.mock("../../../config/api", () => ({ apiRequest: vi.fn() }));
vi.mock("../../../context/UserContext", () => ({ useUser: vi.fn() }));
vi.mock("../../../utils/dialog", () => ({ confirmDialog: vi.fn() }));

const account = {
  id: "customer-id", username: "Mina.Reyes", email: "mina@example.test",
  createdAt: "2026-01-25T10:00:00Z", role: "customer", status: "active",
  deletionRequestedAt: "2026-12-07T05:00:00Z", deletionRequestId: "request-id",
};

beforeEach(() => {
  vi.resetAllMocks();
  useUser.mockReturnValue({ user: { role: "superadmin" } });
});

test("a Superadmin can decline or confirm permanent deletion from the dashboard review queue", async () => {
  let approved = false;
  apiRequest.mockImplementation(async (path, options) => {
    if (options?.method === "PATCH") {
      approved = true;
      return { status: "approved" };
    }
    if (path.startsWith("/users/account-directory/audit")) {
      return {
        total: 1, pageSize: 25,
        logs: [{ id: "event", action: "account_deletion_approved", accountId: account.id, actor: "executive", role: "customer", timestamp: account.deletionRequestedAt }],
      };
    }
    return { accounts: approved ? [] : [account], total: approved ? 0 : 1, pendingCount: approved ? 0 : 1, pageSize: 25 };
  });
  confirmDialog.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  render(<MemoryRouter initialEntries={["/superadmin/dashboard?tab=accounts&view=pending"]}><SuperAdminDashboard /></MemoryRouter>);
  const row = (await screen.findByText("Mina.Reyes")).closest("tr");
  expect(screen.getAllByRole("columnheader").map((header) => header.textContent)).toEqual([
    "Username", "Email", "Date created", "Role", "Status", "Deletion",
  ]);
  expect(within(row).getByText("mina@example.test")).toBeInTheDocument();
  expect(within(row).getByText("Customer")).toBeInTheDocument();
  expect(within(row).getByText(/25 Jan 2026/)).toBeInTheDocument();
  fireEvent.click(within(row).getByRole("button", { name: "Approve deletion" }));
  await waitFor(() => expect(within(row).getByRole("button", { name: "Approve deletion" })).toBeEnabled());
  expect(apiRequest.mock.calls.filter(([, options]) => options?.method === "PATCH")).toHaveLength(0);
  fireEvent.click(within(row).getByRole("button", { name: "Approve deletion" }));
  expect(await screen.findByText("Deletion approved.")).toBeInTheDocument();
  expect(apiRequest).toHaveBeenCalledWith("/users/account-directory/customer-id/deletion-request", {
    method: "PATCH",
    body: JSON.stringify({ decision: "approve", requestId: "request-id" }),
  });
  expect(await screen.findByText("No pending deletion requests match these filters.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Account audit log" }));
  expect(await screen.findByText("Deletion approved")).toBeInTheDocument();
  expect(screen.getByText("executive")).toBeInTheDocument();
});

test("the directory settles when concurrent account changes leave a page empty", async () => {
  apiRequest.mockImplementation(async (path) => ({
    accounts: path.includes("page=1&") ? [account] : [],
    total: 26,
    pendingCount: 1,
    pageSize: 25,
  }));
  render(<MemoryRouter initialEntries={["/superadmin/dashboard?tab=accounts"]}><SuperAdminDashboard /></MemoryRouter>);
  await screen.findByText("Mina.Reyes");
  const roleFilter = screen.getByRole("combobox", { name: "Role" });
  expect(within(roleFilter).getAllByRole("option").map((option) => option.textContent)).toEqual([
    "All roles", "Customer", "Technician", "Admin", "Superadmin",
  ]);
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  expect(screen.getByRole("heading", { name: "Account Management" })).toHaveFocus();
  expect(await screen.findByText("No accounts match these filters.")).toBeInTheDocument();
  expect(screen.queryByText("Loading accounts…")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Previous" }));
  expect(await screen.findByText("Mina.Reyes")).toBeInTheDocument();
});
