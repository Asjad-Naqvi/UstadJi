const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");

const source = fs.readFileSync(require.resolve("../src/services/phone.ts"), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021 },
}).outputText;
const moduleExports = {};

vm.runInNewContext(
  compiled,
  { exports: moduleExports, module: { exports: moduleExports } },
  { filename: "phone.ts" }
);

const { normalizePakistanPhone } = moduleExports;
assert.equal(normalizePakistanPhone("0092 300 1234567"), "+923001234567");
assert.equal(normalizePakistanPhone("0300-1234567"), "+923001234567");
assert.equal(normalizePakistanPhone("+92 (300) 1234567"), "+923001234567");
assert.equal(normalizePakistanPhone("not a phone"), "notaphone");

console.log("PASS: Pakistani phone inputs normalize consistently to +92 format.");
