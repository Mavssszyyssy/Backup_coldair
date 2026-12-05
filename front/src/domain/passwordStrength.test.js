import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "vitest";
import { assessPassword, validateAccountPassword } from "./passwordStrength";

test("web and mobile use the backend password policy", () => {
  const read = (file) => readFileSync(resolve(process.cwd(), file), "utf8")
    .split(/\r?\n/).slice(1).join("\n")
    .replace(/^(?:module\.exports =|export) /m, "");
  const expected = read("../backend/src/domain/passwordStrength.js");
  expect(read("src/domain/passwordStrength.js")).toBe(expected);
  expect(read("../bork5/caact-mobile/utils/passwordStrength.js")).toBe(expected);
});

test("the strength label agrees with validation", () => {
  expect(assessPassword("River.Customer2026!", ["river.customer"])).toMatchObject({
    label: "Weak", error: expect.stringMatching(/username/),
  });
  expect(validateAccountPassword("PlanetVelvet7DriftCopper#")).toBe("");
  expect(validateAccountPassword("Planet velvet 7 drift copper#")).toMatch(/spaces/);
});
