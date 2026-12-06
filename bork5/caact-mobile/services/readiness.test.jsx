import fs from "fs";
import path from "path";
import { filterAndSortProducts, getProductImageAssetKey, normalizeProduct, partitionProductsByAvailability } from "./ecommerceService";
import {
  getPostalCodeCoverageHint,
  getSuggestedPostalCode,
  validatePostalCodeForAddress,
} from "./postalCodeValidation";
import {
  sanitizePhMobileNationalInput,
  toPhMobileNationalInput,
  validatePassword,
  validatePhone,
} from "../utils/authValidation";
import { formatUnitHorsepower } from "./unitDisplayService";
import { formatCartHorsepower, formatCartModel } from "./cartDisplayService";
import { resolveOrderDeliveryStatus } from "./orderStatusService";
import {
  canCustomerCancelServiceRequest,
  getLatestTaskCheckIn,
  isActiveServiceRequest,
} from "./customerHistoryLogic";
import { resolveNotificationRoute } from "./notificationRouteService";

describe("mobile customer readiness rules", () => {
  test("fixed +63 address phone input accepts numeric local input and normalizes pastes", () => {
    expect(sanitizePhMobileNationalInput("9123456789")).toBe("9123456789");
    expect(sanitizePhMobileNationalInput("09123456789")).toBe("9123456789");
    expect(sanitizePhMobileNationalInput("+63 912-345-6789")).toBe("9123456789");
    expect(toPhMobileNationalInput("+639123456789")).toBe("9123456789");
    expect(sanitizePhMobileNationalInput("anlala mehn")).toBeNull();
    expect(sanitizePhMobileNationalInput("091234567891234")).toBeNull();
  });
  test("email verification is backend-authoritative and has no device-local fallback", () => {
    const apiSource = fs.readFileSync(path.join(__dirname, "api.jsx"), "utf8");
    const contextSource = fs.readFileSync(path.join(__dirname, "../context/UserContext.jsx"), "utf8");
    expect(apiSource).toContain("challengeToken");
    expect(contextSource).toContain("api.verifyLoginEmail(challengeToken, code)");
    expect(contextSource).toContain("api.resendLoginEmail(challengeToken)");
  });

  test("ZIP code is required and must match the selected city", () => {
    const address = { region: "CALABARZON", province: "Cavite", city: "Bacoor" };
    expect(validatePostalCodeForAddress({ ...address, postalCode: "" })).toMatch(/required/i);
    expect(validatePostalCodeForAddress({ ...address, postalCode: "4102" })).toBe("");
    expect(validatePostalCodeForAddress({ ...address, postalCode: "1000" })).toMatch(/does not match/i);
    expect(getSuggestedPostalCode(address)).toBe(""); // Bacoor has more than one valid ZIP zone.
    expect(validatePostalCodeForAddress({ ...address, postalCode: "4135" })).toBe("");
    expect(validatePostalCodeForAddress({ ...address, city: "Quezon City", postalCode: "1100" })).toMatch(/city, province, and region/i);

    const pasayAddress = {
      region: "NCR",
      province: "Metro Manila",
      city: "Pasay City",
      barangay: "Barangay 142",
    };
    expect(validatePostalCodeForAddress({ ...pasayAddress, postalCode: "1300" })).toBe("");
    expect(validatePostalCodeForAddress({ ...pasayAddress, postalCode: "4102" })).toMatch(/does not match/i);

    const muntinlupaAddress = {
      region: "National Capital Region (NCR)",
      province: "Metro Manila",
      city: "City of Muntinlupa",
      barangay: "Alabang",
    };
    expect(validatePostalCodeForAddress({ ...muntinlupaAddress, postalCode: "1770" })).toBe("");
    expect(validatePostalCodeForAddress({ ...muntinlupaAddress, postalCode: "1780" })).toBe("");
    expect(validatePostalCodeForAddress({ ...muntinlupaAddress, postalCode: "1300" })).toMatch(/does not match/i);

    const malolosAddress = {
      region: "Region III (Central Luzon)", province: "Bulacan", city: "City of Malolos", municipalityCode: "031410000",
    };
    expect(getSuggestedPostalCode(malolosAddress)).toBe("3000");
    expect(validatePostalCodeForAddress({ ...malolosAddress, postalCode: "3000" })).toBe("");
    expect(validatePostalCodeForAddress({ ...malolosAddress, postalCode: "1000" })).toMatch(/does not match/i);

    const unlistedAddress = {
      region: "Bangsamoro Autonomous Region In Muslim Mindanao (BARMM)", province: "Special Geographic Area",
      city: "Kadayangan", municipalityCode: "1999903000", postalCode: "9410",
    };
    expect(validatePostalCodeForAddress(unlistedAddress)).toBe("");
    expect(getPostalCodeCoverageHint(unlistedAddress)).toMatch(/not published/i);
  });

  test("customer product filters preserve real inventory records", () => {
    const products = [
      { id: "1", name: "Cold Air One", brand: "Cold Air", model: "CA-1", sku: "CA-1", category: "split", price: 20000 },
      { id: "2", name: "Other Window", brand: "Other", model: "OT-1", sku: "OT-1", category: "window", price: 15000 },
    ];
    expect(filterAndSortProducts(products, { selectedBrand: "Cold Air" })).toHaveLength(1);
    expect(filterAndSortProducts(products, { searchTerm: "OT-1" })[0].id).toBe("2");
  });

  test("shop keeps unavailable products after available products for display", () => {
    const products = [
      { id: "sold-out", inStock: false },
      { id: "ready-1", inStock: true },
      { id: "ready-2", inStock: true },
    ];
    const groups = partitionProductsByAvailability(products);
    expect(groups.available.map((product) => product.id)).toEqual(["ready-1", "ready-2"]);
    expect(groups.unavailable.map((product) => product.id)).toEqual(["sold-out"]);
  });

  test("mobile shop uses bundled catalog images for each seeded model family", () => {
    expect(getProductImageAssetKey({ sku: "12345678", brand: "Samsung" })).toBe(
      "samsung-windfree-wallmount.png",
    );
    expect(getProductImageAssetKey({ sku: "123456789", brand: "Samsung" })).toBe(
      "samsung-windfree-wallmount.png",
    );
    expect(getProductImageAssetKey({ sku: "WA70F13E4LTC", brand: "Samsung" })).toBe(
      "samsung-bespoke-ai.png",
    );
    expect(getProductImageAssetKey({ sku: "TAC-10CSD-KEI-S-2" })).toBe(
      "tcl-breezein-kei2.png",
    );
    expect(getProductImageAssetKey({ sku: "53CNV030WTHP" })).toBe(
      "carrier-opus-53cnv.png",
    );
    expect(getProductImageAssetKey({ sku: "AR12TYHYE" })).toBe(
      "samsung-ar9500t.png",
    );
    expect(getProductImageAssetKey({ sku: "unknown-model" })).toBe("generic-ac.jpg");
  });

  test("new catalog products show their linked photo instead of a bundled generic model", () => {
    const linked = normalizeProduct({ id: "new", sku: "NEW-AC-1", brand: "Samsung", name: "New AC", image: "https://images.example.com/new-ac.webp" });
    expect(linked.imageSource).toBeNull();
    expect(linked.imageUrl).toBe("https://images.example.com/new-ac.webp");
    const unlinked = normalizeProduct({ id: "fallback", sku: "NEW-AC-2" });
    expect(unlinked.imageSource).toBeTruthy();
    expect(unlinked.imageUrl).toBe("");
    const known = normalizeProduct({ id: "known", sku: "12345678", image: "https://images.example.com/old.jpg" });
    expect(known.imageSource).toBeTruthy();
  });

  test("mobile credentials apply phone and password limits", () => {
    expect(validatePhone("09123456789")).toBe("");
    expect(validatePhone("123")).toBeTruthy();
    expect(validatePassword("PlanetVelvet7DriftCopper#")).toBe("");
    expect(validatePassword("é".repeat(37))).toMatch(/72 bytes/);
  });

  test("registered AC units show their recorded horsepower", () => {
    expect(formatUnitHorsepower({ capacityHp: 2.5 })).toBe("2.5 HP");
    expect(formatUnitHorsepower({ horsepower: "1.0HP" })).toBe("1 HP");
    expect(formatUnitHorsepower({})).toBe("Not recorded");
    expect(formatUnitHorsepower(null)).toBe("Not recorded");
  });

  test("AC unit details use pages, technician-recorded room size, and customer-visible GPS check-in", () => {
    const detailsSource = fs.readFileSync(
      path.join(__dirname, "..", "app", "customer", "units", "[id].jsx"),
      "utf8",
    );
    const historySource = fs.readFileSync(
      path.join(__dirname, "customerHistoryService.jsx"),
      "utf8",
    );

    expect(detailsSource).toContain("DETAIL_PAGES");
    expect(detailsSource).toContain('label={t("Room size")}');
    expect(detailsSource).not.toContain("Save Room Size");
    expect(detailsSource).toContain("Current Visit Check-in");
    expect(detailsSource).toContain("Latest Recorded Check-in");
    expect(detailsSource).toContain("Open Check-in Map");
    expect(detailsSource).toContain("When is my next service?");
    expect(detailsSource).toContain("What work has been done?");
    expect(historySource).toContain('String(task.customerId || "") === String(userId)');
    expect(detailsSource).toContain('["Open", activeRequests.length]');
    expect(detailsSource).toContain('["Assigned visits", history.linkedTasks.length]');
    expect(detailsSource).toContain('["Completed", history.completedServices.length]');
    expect(detailsSource).toContain('<CustomerRequestTimeline');
    expect(detailsSource).toContain('label={t("Service visits")} controlsPosition="top"');
    expect(detailsSource).not.toContain('label="Request timeline"');
    expect(detailsSource).toContain("Cancel Request");
    expect(detailsSource).toContain("cancelServiceRequest");
    expect(fs.readFileSync(
      path.join(__dirname, "..", "app", "customer", "services.jsx"),
      "utf8",
    )).toContain('params: { id: selectedUnit.id, page: "service" }');
    expect(isActiveServiceRequest({ status: "Completed" })).toBe(false);
    expect(isActiveServiceRequest({ status: "In Progress" })).toBe(true);
    expect(isActiveServiceRequest({ status: "On Hold" })).toBe(true);
    expect(canCustomerCancelServiceRequest({ status: "Submitted" })).toBe(true);
    expect(canCustomerCancelServiceRequest({ status: "Assigned" })).toBe(true);
    expect(canCustomerCancelServiceRequest({ status: "In Progress" })).toBe(false);
    expect(canCustomerCancelServiceRequest({ status: "Completed" })).toBe(false);
    expect(getLatestTaskCheckIn([
      { id: "old", payload: { checkIn: { checkedInAt: "2026-01-01T00:00:00.000Z" } } },
      { id: "new", checkIn: { checkedInAt: "2026-02-01T00:00:00.000Z" } },
    ])?.task?.id).toBe("new");
  });

  test("mobile cart shows model and horsepower with add-to-cart feedback", () => {
    const shopSource = fs.readFileSync(
      path.join(__dirname, "..", "app", "customer", "shop.jsx"),
      "utf8",
    );
    const checkoutSource = fs.readFileSync(
      path.join(__dirname, "..", "app", "customer", "checkout.jsx"),
      "utf8",
    );
    const ordersSource = fs.readFileSync(
      path.join(__dirname, "..", "app", "customer", "orders.jsx"),
      "utf8",
    );

    expect(formatCartModel({ sku: "HSN24IPX3" })).toBe("HSN24IPX3");
    expect(formatCartModel({ serialUnits: [{ productSku: "HSN24IPX3" }] })).toBe("HSN24IPX3");
    expect(formatCartHorsepower({ specs: "2.5HP Inverter" })).toBe("2.5 HP");
    expect(shopSource).toContain('{t("Model")}: {formatCartModel(item)}');
    expect(shopSource).toContain('{t("Horsepower")}: {formatCartHorsepower(item)}');
    expect(shopSource).toContain('{t("Added to cart")}');
    expect(checkoutSource).toContain('{t("Model")}: {formatCartModel(item)}');
    expect(ordersSource).toContain('{t("Model")}: {formatCartModel(item)}');
  });

  test("login uses clear email verification and account recovery wording", () => {
    const loginSource = fs.readFileSync(
      path.join(__dirname, "..", "app", "(auth)", "login.jsx"),
      "utf8",
    );
    const recoverSource = fs.readFileSync(
      path.join(__dirname, "..", "app", "(auth)", "recover", "index.jsx"),
      "utf8",
    );
    expect(loginSource).toContain("I have a different account");
    expect(loginSource).toContain("Resend code");
    expect(loginSource).toContain("I don't have an account");
    expect(loginSource).toContain('title="Reset Password"');
    expect(loginSource).not.toContain('title="Forgot Password?"');
    expect(recoverSource).toContain('title="Reset Password"');
    expect(recoverSource).not.toContain('title="Recover Account"');
    expect(loginSource).toContain('router.push("/recover")');
    expect(loginSource).toContain('variant="secondary"');
    expect(loginSource).toContain('variant="ghost"');
  });

  test("pending warranties explain automatic activation without an acceptance action", () => {
    const detailsSource = fs.readFileSync(
      path.join(__dirname, "..", "app", "customer", "units", "[id].jsx"),
      "utf8",
    );
    expect(detailsSource).toContain("Waiting for installation verification");
    expect(detailsSource).toContain("You do not need to activate this yourself");
    expect(detailsSource).toContain("What happens next");
  });

  test("completed orders override stale delivery state and use a readable progress timeline", () => {
    const ordersSource = fs.readFileSync(
      path.join(__dirname, "..", "app", "customer", "orders.jsx"),
      "utf8",
    );
    expect(resolveOrderDeliveryStatus("complete", "pending")).toBe("DELIVERED");
    expect(ordersSource).toContain("OrderStepTimeline");
    expect(ordersSource).toContain("Cash on delivery");
  });

  test("address editing keeps one save action and a compact default-address choice", () => {
    const settingsSource = fs.readFileSync(
      path.join(__dirname, "..", "app", "customer", "settings.jsx"),
      "utf8",
    );
    const bottomSheetSource = fs.readFileSync(
      path.join(__dirname, "..", "components", "ui", "BottomSheetSelect.jsx"),
      "utf8",
    );
    expect(settingsSource).toContain("Use as my default delivery address");
    expect(settingsSource).toContain("This choice will be applied when you save the address");
    expect(settingsSource).toContain('label={t("ZIP Code *")}');
    expect(settingsSource).toContain("showKeyboardDone");
    expect(settingsSource).not.toContain("Valid ZIP code range");
    expect(bottomSheetSource).toContain("searchInputRef.current?.blur?.()");
    expect(bottomSheetSource).toContain("onDismiss={dismissKeyboard}");
    expect(settingsSource).not.toContain('title={addressForm.isDefault ? "Default delivery address"');
  });

  test("installation arrival requires an explicit customer-presence decision", () => {
    const informationSource = fs.readFileSync(
      path.join(__dirname, "..", "app", "technician", "task", "[id]", "information.jsx"),
      "utf8",
    );
    expect(informationSource).toContain("Confirm customer presence");
    expect(informationSource).toContain("Nobody is present");
    expect(informationSource).toContain("Customer is present");
    expect(informationSource).toContain("confirmInstallationArrival(id)");
    expect(informationSource).toContain("task?.timeSlot");
  });

  test("technician installation captures room capacity and AMP alerts open the unit", () => {
    const registrationSource = fs.readFileSync(
      path.join(__dirname, "..", "app", "technician", "task", "[id]", "amp-registration.jsx"),
      "utf8",
    );
    expect(registrationSource).toContain("Room capacity check");
    expect(registrationSource).toContain("roomSizeSqm");
    expect(registrationSource).toContain("Save room size and verify unit");
    expect(registrationSource).toContain("BottomSheetSelect");
    expect(registrationSource).toContain("ROOM_SIZE_OPTIONS");
    expect(registrationSource).toContain("It does not change the history-based servicing interval");
    expect(registrationSource).not.toContain("dustExposure");
    expect(registrationSource).not.toContain("coastalExposure");
    const historySource = fs.readFileSync(
      path.join(__dirname, "..", "components", "technician", "UnitHistoryPanel.jsx"),
      "utf8",
    );
    expect(historySource).toContain("Major-Component Policy");
    expect(historySource).toContain("compressor/motor and control board");
    for (const category of ["maintenance_due", "amp_due_soon", "amp_overdue"]) {
      expect(resolveNotificationRoute({ category, targetId: "unit id" }, "customer"))
        .toBe("/customer/units/unit%20id?page=amp");
    }
    expect(resolveNotificationRoute({ targetType: "warranty", targetId: "unit id" }, "customer"))
      .toBe("/customer/units/unit%20id?page=warranty");
  });

  test("mobile notifications translate website routes to valid app screens", () => {
    expect(resolveNotificationRoute({ route: "/contact" }, "customer")).toBe("/customer/contact");
    expect(resolveNotificationRoute({ route: "/contact", targetType: "contact_message", targetId: "message-1" }, "customer")).toBe("/customer/contact?messageId=message-1");
    expect(resolveNotificationRoute({ route: "/my-orders" }, "customer")).toBe("/customer/orders");
    expect(resolveNotificationRoute({ route: "/customer/service-requests" }, "customer")).toBe("/customer/services");
    expect(resolveNotificationRoute({ route: "/tech/tasks/TSK-1" }, "technician")).toBe("/technician/tasks");
    expect(resolveNotificationRoute({ route: "/technician/tasks" }, "technician")).toBe("/technician/tasks?schedule=all");
    expect(resolveNotificationRoute({ route: "/technician/tasks", targetType: "task", targetId: "TSK-1" }, "technician")).toBe("/technician/task/TSK-1/information");
  });

  test("customer support stays current and opens a notification's selected message", () => {
    const contactSource = fs.readFileSync(
      path.join(__dirname, "..", "app", "customer", "contact.jsx"),
      "utf8",
    );
    expect(contactSource).toContain("startLiveRefresh(loadHistory)");
    expect(contactSource).toContain("title={t('Selected Support Message')}");
    expect(contactSource).toContain("focusedMessageId");
  });

  test("customer AC details show technician-recorded room size without edit controls", () => {
    const unitSource = fs.readFileSync(
      path.join(__dirname, "..", "app", "customer", "units", "[id].jsx"),
      "utf8",
    );
    expect(unitSource).toContain('label={t("Room size")}');
    expect(unitSource).toContain('t("Recorded by the technician during installation")');
    expect(unitSource).not.toContain("Save Room Size");
    expect(unitSource).not.toContain("updateAmpRoomSize");
  });

  test("technician maintenance uses a service report instead of installation progress", () => {
    const detailsSource = fs.readFileSync(
      path.join(__dirname, "..", "app", "technician", "task", "[id]", "information.jsx"),
      "utf8",
    );
    const completionSource = fs.readFileSync(
      path.join(__dirname, "..", "app", "technician", "task", "[id]", "complete-service.jsx"),
      "utf8",
    );
    const logSource = fs.readFileSync(path.join(__dirname, "unitServiceLogStorage.jsx"), "utf8");

    expect(detailsSource).toContain("isInstallationWorkOrder");
    expect(detailsSource).toContain("Add service note and final costs");
    expect(detailsSource).toContain("Confirm payment and complete");
    expect(detailsSource).toContain("Open check-in map");
    expect(detailsSource).toContain("formatWarrantyStatus");
    expect(completionSource).toContain("Complete service visit");
    expect(completionSource).toContain("<ServiceReportQuickChoices");
    expect(completionSource).toContain("onFindingsChange={editReportField(setFindings)}");
    expect(logSource).toContain("serviceActions");
  });

  test("work-order details use a stable, action-first page order", () => {
    const detailsSource = fs.readFileSync(
      path.join(__dirname, "..", "app", "technician", "task", "[id]", "information.jsx"),
      "utf8",
    );
    expect(detailsSource).toContain("setDetailPage(0)");
    expect(detailsSource).toContain("InstallationTimeline");
    expect(detailsSource).toContain('installation: [');
    expect(detailsSource).toMatch(/installation:\s*\[\s*\{ key: "overview"[\s\S]*\{ key: "unit"[\s\S]*\{ key: "proof"/);
    expect(detailsSource).toContain("installationTask ? WORK_ORDER_PAGES.installation : WORK_ORDER_PAGES.service");
    expect(detailsSource).toContain('activePage.key === "service"');
    expect(detailsSource).toContain("!isInstallationWorkOrder(loadedTask)");
    expect(detailsSource).toContain("!installationTask ? <ServicePaymentCard");
    expect(detailsSource.indexOf('title={t("Next Action")}')).toBeLessThan(detailsSource.indexOf('title={t("Customer & Schedule")}'));
    expect(detailsSource).toContain('activePage.key === "proof" && task?.visitAttempt?.id');
    expect(detailsSource).not.toContain("(detailPage === 0 || detailPage === 3) && task?.visitAttempt?.id");
    expect(detailsSource).not.toContain("DETAIL_PAGES");
  });

  test("customer screens distinguish loading from a real empty account", () => {
    const homeSource = fs.readFileSync(path.join(__dirname, "..", "app", "customer", "home.jsx"), "utf8");
    const servicesSource = fs.readFileSync(path.join(__dirname, "..", "app", "customer", "services.jsx"), "utf8");
    expect(homeSource).toContain("Loading your latest account activity");
    expect(homeSource).toContain("loading ? (");
    expect(servicesSource).toContain("loadingUnits");
    expect(servicesSource).toContain("Loading registered AC units and open requests");
  });

  test("COD receipts use customer-friendly payment wording", () => {
    const receiptSource = fs.readFileSync(path.join(__dirname, "..", "app", "customer", "receipt", "[id].jsx"), "utf8");
    const orderStorageSource = fs.readFileSync(path.join(__dirname, "orderStorage.jsx"), "utf8");
    expect(receiptSource).toContain("Paid on Delivery");
    expect(receiptSource).toContain("paymentMethodLabel(");
    expect(require("./paymentMethodLabel").paymentMethodLabel("cod")).toBe("Cash on Delivery");
    expect(receiptSource).toContain("Cash collected upon delivery");
    expect(orderStorageSource).toContain("paymongo: order.paymongo || null");
  });
});
