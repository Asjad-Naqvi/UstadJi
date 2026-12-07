// Exercise the actual review API client with platform and HTTP boundaries stubbed.
// No Expo runtime, database, or network requests are involved.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

async function main() {
  const calls = [];
  let createError = false;
  const customerReview = {
    id: 'customer-review',
    bookingId: 'fixture-booking',
    direction: 'CUSTOMER_TO_PROVIDER',
    rating: 5,
    comment: 'Great service',
    tags: ['professional'],
    createdAt: '2026-12-02T12:00:00.000Z',
    reviewer: { displayName: 'A. Customer' },
  };
  const providerReview = {
    id: 'provider-review',
    bookingId: 'fixture-booking',
    direction: 'PROVIDER_TO_CUSTOMER',
    rating: 4,
    comment: 'Clear instructions',
    tags: ['punctual', 'respectful'],
    createdAt: '2026-12-02T12:00:00.000Z',
    reviewer: { displayName: 'A. Provider' },
  };
  const booking = {
    id: 'fixture-booking',
    status: 'COMPLETED',
    review: customerReview,
    customerReview,
    providerReview,
  };
  const session = { token: null };
  const exports = {};
  const source = fs.readFileSync(require.resolve('../src/services/api.ts'), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021 },
  }).outputText;
  const sandbox = {
    exports,
    module: { exports },
    URLSearchParams,
    process: { env: { EXPO_PUBLIC_API_BASE_URL: 'http://fixture.test///' } },
    console: { log() {} },
    require(name) {
      if (name === 'react-native') {
        return { Platform: { OS: 'web' }, NativeModules: {} };
      }
      if (name === './session-storage') {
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
      if (url.endsWith('/auth/login')) {
        const credentials = JSON.parse(init.body);
        return {
          ok: true,
          json: async () => ({
            accessToken: credentials.email.startsWith('provider')
              ? 'fixture-provider-token'
              : 'fixture-customer-token',
          }),
        };
      }
      if (init.method === 'POST' && url.endsWith('/reviews')) {
        const payload = JSON.parse(init.body);
        if (payload.tags?.includes('not-a-review-tag')) {
          return {
            ok: false,
            json: async () => ({ message: 'Invalid review tag' }),
          };
        }
        if (createError) {
          return {
            ok: false,
            json: async () => ({ message: ['Booking must be completed', 'Review rejected'] }),
          };
        }
        if (!init.headers.Authorization?.startsWith('Bearer fixture-')) {
          return { ok: false, json: async () => ({ message: 'Unauthorized' }) };
        }
        const isProvider = init.headers.Authorization === 'Bearer fixture-provider-token';
        return {
          ok: true,
          json: async () => ({
            ...(isProvider ? providerReview : customerReview),
          }),
        };
      }
      if (url.endsWith('/bookings/fixture-booking')) {
        return {
          ok: true,
          json: async () => booking,
        };
      }
      if (url.includes('/customers/customer%2Fone/reviews')) {
        return {
          ok: true,
          json: async () => ({
            reviews: [providerReview],
            nextCursor: null,
            summary: {
              averageRating: 4,
              reviewCount: 1,
              histogram: [
                { rating: 1, count: 0 },
                { rating: 2, count: 0 },
                { rating: 3, count: 0 },
                { rating: 4, count: 1 },
                { rating: 5, count: 0 },
              ],
            },
          }),
        };
      }
      if (url.includes('/customers/') && url.includes('/reviews')) {
        return {
          ok: false,
          json: async () => ({ message: 'Customer not found' }),
        };
      }
      if (url.includes('/providers/provider%2Fone/reviews')) {
        return {
          ok: true,
          json: async () => ({
            reviews: [customerReview],
            nextCursor: 'next/cursor',
            summary: {
              averageRating: 5,
              reviewCount: 1,
              histogram: [
                { rating: 1, count: 0 },
                { rating: 2, count: 0 },
                { rating: 3, count: 0 },
                { rating: 4, count: 0 },
                { rating: 5, count: 1 },
              ],
            },
          }),
        };
      }
      if (url.includes('/providers/') && url.includes('/reviews')) {
        return {
          ok: false,
          json: async () => ({ message: 'Provider not found' }),
        };
      }
      if (url.endsWith('/reviews')) {
        return {
          ok: false,
          json: async () => ({ message: ['Booking must be completed', 'Review rejected'] }),
        };
      }
      throw new Error(`Unexpected request: ${init.method || 'GET'} ${url}`);
    },
  };

  vm.runInNewContext(compiled, sandbox, { filename: 'api.ts' });
  const { api } = exports;

  await assert.rejects(
    () =>
      api.createReview({
        bookingId: 'fixture-booking',
        rating: 5,
      }),
    /log in/
  );
  assert.equal(calls.length, 0);

  await api.login('customer@example.test', 'fixture-password');
  const input = {
    bookingId: 'fixture-booking',
    rating: 5,
    comment: 'Great service',
    tags: ['professional'],
  };
  const created = await api.createReview(input);
  const createCall = calls.at(-1);
  assert.equal(createCall.url, 'http://fixture.test/reviews');
  assert.equal(createCall.init.method, 'POST');
  assert.equal(createCall.init.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(createCall.init.body), input);
  assert.equal(createCall.init.headers.Authorization, 'Bearer fixture-customer-token');
  assert.equal(created.id, 'customer-review');
  assert.equal(created.direction, 'CUSTOMER_TO_PROVIDER');
  assert.equal(created.reviewer.displayName, 'A. Customer');

  const loadedBooking = await api.getBooking('fixture-booking');
  assert.equal(loadedBooking.review.direction, 'CUSTOMER_TO_PROVIDER');
  assert.equal(loadedBooking.customerReview.direction, 'CUSTOMER_TO_PROVIDER');
  assert.equal(loadedBooking.providerReview.direction, 'PROVIDER_TO_CUSTOMER');

  const page = await api.getProviderReviews('provider/one', {
    limit: 2,
    cursor: 'next/cursor',
  });
  const listCall = calls.at(-1);
  assert.equal(
    listCall.url,
    'http://fixture.test/providers/provider%2Fone/reviews?limit=2&cursor=next%2Fcursor'
  );
  assert.equal(listCall.init.method, undefined);
  assert.equal(page.reviews[0].rating, 5);
  assert.equal(page.nextCursor, 'next/cursor');
  assert.equal(page.summary.histogram[4].count, 1);

  const customerPage = await api.getCustomerReviews('customer/one', {
    limit: 3,
    cursor: 'older/cursor',
  });
  const customerListCall = calls.at(-1);
  assert.equal(
    customerListCall.url,
    'http://fixture.test/customers/customer%2Fone/reviews?limit=3&cursor=older%2Fcursor'
  );
  assert.equal(customerPage.reviews[0].direction, 'PROVIDER_TO_CUSTOMER');
  assert.equal(customerPage.summary.histogram[3].count, 1);

  await api.login('provider@example.test', 'fixture-password');
  const providerCreated = await api.createReview({
    bookingId: 'fixture-booking',
    rating: 4,
    comment: 'Clear instructions',
    tags: ['punctual', 'respectful'],
  });
  const providerCreateCall = calls.at(-1);
  assert.equal(providerCreateCall.init.headers.Authorization, 'Bearer fixture-provider-token');
  assert.deepEqual(JSON.parse(providerCreateCall.init.body).tags, ['punctual', 'respectful']);
  assert.equal(providerCreated.direction, 'PROVIDER_TO_CUSTOMER');

  await assert.rejects(
    () =>
      api.createReview({
        bookingId: 'fixture-booking',
        rating: 4,
        tags: ['not-a-review-tag'],
      }),
    /Invalid review tag/
  );

  createError = true;
  await assert.rejects(
    () => api.createReview({ bookingId: 'fixture-booking', rating: 5 }),
    /Booking must be completed, Review rejected/
  );
  await assert.rejects(
    () => api.getProviderReviews('missing-provider'),
    /Provider not found/
  );
  await assert.rejects(
    () => api.getCustomerReviews('missing-customer'),
    /Customer not found/
  );
  console.log('PASS: two-sided review POST auth, booking review fields, provider/customer review pagination and error handling. No network requests.');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
