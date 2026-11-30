import { readFileSync, writeFileSync } from "node:fs";

const source = readFileSync(new URL("../backend/src/domain/passwordStrength.js", import.meta.url), "utf8");
const client = source.replace('const zxcvbn = require("zxcvbn");', 'import zxcvbn from "zxcvbn";')
  .replace(/^module\.exports = /m, "export ");
for (const path of ["../front/src/domain/passwordStrength.js", "../bork5/caact-mobile/utils/passwordStrength.js"]) {
  writeFileSync(new URL(path, import.meta.url), client);
}
