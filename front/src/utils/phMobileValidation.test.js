import { describe, expect, it } from "vitest";
import {
  canonicalizePhMobile,
  sanitizePhMobileNationalInput,
  toPhMobileNationalInput,
} from "./phMobileValidation";

describe("fixed +63 delivery phone input", () => {
  it("accepts numeric local input and normalizes national or international pastes", () => {
    expect(sanitizePhMobileNationalInput("9123456789")).toBe("9123456789");
    expect(sanitizePhMobileNationalInput("09123456789")).toBe("9123456789");
    expect(sanitizePhMobileNationalInput("+63 912-345-6789")).toBe("9123456789");
    expect(canonicalizePhMobile("9123456789")).toBe("09123456789");
    expect(toPhMobileNationalInput("+639123456789")).toBe("9123456789");
  });

  it("rejects letters, non-Philippine prefixes, and values longer than the local number", () => {
    expect(sanitizePhMobileNationalInput("anlala mehn")).toBeNull();
    expect(sanitizePhMobileNationalInput("8123456789")).toBeNull();
    expect(sanitizePhMobileNationalInput("091234567891234")).toBeNull();
  });
});
