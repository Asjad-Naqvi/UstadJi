const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");

function loadTypeScript(relativePath, sandbox) {
  const source = fs.readFileSync(require.resolve(relativePath), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021 },
  }).outputText;
  const module = { exports: {} };
  vm.runInNewContext(compiled, { ...sandbox, exports: module.exports, module });
  return module.exports;
}

async function main() {
  const calls = [];
  const session = { token: null };
  const booking = { id: "booking/with space", rescheduleStatus: "PENDING" };
  const apiModule = loadTypeScript("../src/services/api.ts", {
    URLSearchParams,
    process: { env: { EXPO_PUBLIC_API_BASE_URL: "https://api.fixture.test" } },
    console: { log() {} },
    require(name) {
      if (name === "react-native") return { Platform: { OS: "web" }, NativeModules: {} };
      if (name === "./session-storage") {
        return {
          readStoredAccessToken: async () => session.token,
          storeAccessToken: async (token) => { session.token = token; },
          removeStoredAccessToken: async () => { session.token = null; },
        };
      }
      throw new Error(`Unexpected module: ${name}`);
    },
    fetch: async (url, init = {}) => {
      calls.push({ url, init });
      if (url.endsWith("/auth/login")) {
        return { ok: true, json: async () => ({ accessToken: "fixture-token" }) };
      }
      return { ok: true, json: async () => url.endsWith("/messages") ? [] : booking };
    },
  });
  const { api } = apiModule;
  await api.login("customer@example.test", "secret");

  const rescheduleBody = {
    newDate: "2030-01-03",
    newStartTime: "10:00",
    newEndTime: "11:00",
  };
  await api.rescheduleBooking("booking/with space", rescheduleBody);
  await api.counterReschedule("booking/with space", rescheduleBody);
  await api.respondToReschedule("booking/with space", "accept");
  await api.respondToReschedule("booking/with space", "decline");
  await api.getBookingMessages("booking/with space");
  await api.sendBookingMessage("booking/with space", "See you then");

  const bookingCalls = calls.slice(1);
  assert.deepEqual(
    bookingCalls.map(({ url, init }) => [url, init.method || "GET"]),
    [
      ["https://api.fixture.test/bookings/booking%2Fwith%20space/reschedule", "POST"],
      ["https://api.fixture.test/bookings/booking%2Fwith%20space/reschedule/counter", "POST"],
      ["https://api.fixture.test/bookings/booking%2Fwith%20space/reschedule/accept", "POST"],
      ["https://api.fixture.test/bookings/booking%2Fwith%20space/reschedule/decline", "POST"],
      ["https://api.fixture.test/bookings/booking%2Fwith%20space/messages", "GET"],
      ["https://api.fixture.test/bookings/booking%2Fwith%20space/messages", "POST"],
    ]
  );
  assert.equal(bookingCalls[0].init.headers.Authorization, "Bearer fixture-token");
  assert.deepEqual(JSON.parse(bookingCalls[1].init.body), rescheduleBody);
  assert.deepEqual(JSON.parse(bookingCalls[5].init.body), { body: "See you then" });

  const localDate = loadTypeScript("../src/services/local-date.ts", {});
  const isAllowed = localDate.isMoreThanTenMinutesBeforeAppointment;
  const now = Date.parse("2030-01-03T05:00:00.000Z"); // 10:00 in Asia/Karachi.
  assert.equal(isAllowed("2030-01-03", "10:11", new Date(now)), true);
  assert.equal(isAllowed("2030-01-03", "10:10", new Date(now)), false);
  assert.equal(isAllowed("2030-01-03", "10:09", new Date(now)), false);

  console.log("PASS: reschedule/chat API routes and exact Asia/Karachi 10-minute cutoff.");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
