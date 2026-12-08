const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");

const source = fs.readFileSync(
  require.resolve("../src/services/booking-recovery.ts"),
  "utf8"
);
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2021,
  },
}).outputText;
const sandboxModule = { exports: {} };
vm.runInNewContext(compiled, { exports: sandboxModule.exports, module: sandboxModule }, {
  filename: "booking-recovery.ts",
});

const {
  getAlternativeBookingParams,
  getRemainingResponseSeconds,
  keepEarliestOfferDeadline,
} = sandboxModule.exports;
const rejected = {
  id: "booking-rejected",
  providerId: "provider-original",
  status: "REJECTED",
  matchingState: "CUSTOMER_ACTION_REQUIRED",
};
const expired = {
  ...rejected,
  id: "booking-expired",
  status: "EXPIRED",
};

assert.deepEqual(
  JSON.parse(JSON.stringify(getAlternativeBookingParams(rejected))),
  { bookingId: "booking-rejected", excludeProviderId: "provider-original" }
);
assert.deepEqual(
  JSON.parse(JSON.stringify(getAlternativeBookingParams(expired))),
  { bookingId: "booking-expired", excludeProviderId: "provider-original" }
);
assert.equal(
  getAlternativeBookingParams({ ...rejected, status: "CANCELLED" }),
  null
);
assert.equal(
  getAlternativeBookingParams({ ...rejected, matchingState: "ACTIVE" }),
  null
);
assert.equal(
  getRemainingResponseSeconds("2030-01-03T12:30:00.000Z", Date.parse("2030-01-03T12:00:00.000Z")),
  1800
);
assert.equal(
  getRemainingResponseSeconds("2030-01-03T12:00:01.500Z", Date.parse("2030-01-03T12:00:00.000Z")),
  2
);
assert.equal(
  getRemainingResponseSeconds("2030-01-03T11:59:59.000Z", Date.parse("2030-01-03T12:00:00.000Z")),
  0
);
assert.equal(getRemainingResponseSeconds(null), null);
assert.equal(getRemainingResponseSeconds("not-a-deadline"), null);
assert.equal(
  keepEarliestOfferDeadline(
    Date.parse("2030-01-03T12:30:00.000Z"),
    Date.parse("2030-01-03T12:31:00.000Z")
  ),
  Date.parse("2030-01-03T12:30:00.000Z")
);
assert.equal(
  keepEarliestOfferDeadline(
    Date.parse("2030-01-03T12:30:00.000Z"),
    Date.parse("2030-01-03T12:29:00.000Z")
  ),
  Date.parse("2030-01-03T12:29:00.000Z")
);

console.log("PASS: My Orders alternative eligibility and original booking params; countdown uses the absolute server deadline without extending it.");
