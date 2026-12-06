import { describe, expect, it } from "vitest";
import {
  getPostalCodeCoverageHint,
  getSuggestedPostalCode,
  validatePostalCodeForAddress,
} from "./location/postalCodeValidation";
import { getBarangaysByCity } from "./location/addressSelectors";
import { computePurchaseTotals } from "./purchase/computePurchaseTotals";
import { buildCustomerOrder } from "./purchase/buildCustomerOrder";

describe("customer commerce rules", () => {
  it("requires a ZIP code that matches the selected city", () => {
    const address = { region: "CALABARZON", province: "Cavite", city: "Bacoor" };
    expect(validatePostalCodeForAddress({ ...address, postalCode: "" })).toMatch(/required/i);
    expect(validatePostalCodeForAddress({ ...address, postalCode: "4102" })).toBe("");
    expect(validatePostalCodeForAddress({ ...address, postalCode: "1000" })).toMatch(/does not match/i);
    expect(getSuggestedPostalCode(address)).toBe(""); // Bacoor has more than one valid ZIP zone.
    expect(validatePostalCodeForAddress({ ...address, postalCode: "4135" })).toBe("");

    const pasayAddress = { region: "NCR", province: "Metro Manila", city: "Pasay City", barangay: "Barangay 142" };
    expect(validatePostalCodeForAddress({ ...pasayAddress, postalCode: "1300" })).toBe("");
    expect(validatePostalCodeForAddress({ ...pasayAddress, postalCode: "4102" })).toMatch(/does not match/i);
    expect(getBarangaysByCity("NCR", "Metro Manila", "Pasay City")).toHaveLength(201);

    const muntinlupaAddress = {
      region: "National Capital Region (NCR)", province: "Metro Manila",
      city: "City of Muntinlupa", barangay: "Alabang",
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

  it("preserves horsepower and delivery details in a COD order", () => {
    const totals = computePurchaseTotals({ subtotal: 20000, serviceAreaId: "default", discountAmount: 0 });
    const address = {
      name: "Customer", region: "CALABARZON", province: "Cavite", city: "Bacoor",
      barangay: "Molino I", street: "Block 1 Lot 2", postalCode: "4102", phone: "09123456789",
    };
    const order = buildCustomerOrder({
      orderId: "ORD-TEST",
      trackingNumber: "TRK-TEST",
      cartItems: [{ id: "p1", name: "Split Unit", price: 20000, quantity: 1, horsepower: 1.5 }],
      address,
      paymentMethod: "cod",
      serviceAreaId: "default",
      totals,
    });
    expect(order.items[0].horsepower).toBe(1.5);
    expect(order.address.postalCode).toBe("4102");
    expect(order.paymentMethod).toBe("cod");
  });
});
