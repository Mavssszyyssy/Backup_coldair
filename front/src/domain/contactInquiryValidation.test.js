import { expect, test } from "vitest";
import {
  validateContactInquiry,
  validateContactName,
  validateContactPhone,
} from "./contactInquiryValidation";

test("contact names accept legitimate multi-part names but reject extra spacing, emoji, and filler", () => {
  expect(validateContactName("Ana Maria Dela")).toBe("");
  expect(validateContactName("Ana María de la Cruz Jr.")).toBe("");
  expect(validateContactName("Jo😊 Smith")).toMatch(/letters, spaces/i);
  expect(validateContactName("test test")).toMatch(/repeated or placeholder/i);
  expect(validateContactName("Ana  Maria Dela Cruz")).toMatch(/letters, spaces/i);
});

test("optional contact phone accepts Philippine phone formatting but rejects letters", () => {
  expect(validateContactPhone("")).toBe("");
  expect(validateContactPhone("+63 912-345-6789")).toBe("");
  expect(validateContactPhone("anlala mehn")).toMatch(/digits and phone formatting/i);
});

test("support inquiry limits block overlong word counts and meaningless messages", () => {
  const message = "The air conditioner stops cooling after running for several minutes each afternoon.";
  expect(validateContactInquiry({ subject: "Air conditioner repair", message })).toBe("");
  expect(validateContactInquiry({
    subject: "One two three four five six seven eight nine ten eleven twelve thirteen",
    message,
  })).toMatch(/12 words or fewer/);
  expect(validateContactInquiry({ subject: "bhjkh kjhkhk hjkjk lhhh", message })).toMatch(/clear subject/i);
});
