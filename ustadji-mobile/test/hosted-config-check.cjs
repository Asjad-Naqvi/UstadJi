const assert = require('node:assert/strict');
const configure = require('../app.config');
const original = { ...process.env };
try {
  delete process.env.USTADJI_REQUIRE_HOSTED_API;
  const config = { name: 'fixture' };
  process.env.EAS_BUILD_PROFILE = 'preview';
  delete process.env.EXPO_PUBLIC_API_BASE_URL;
  assert.throws(() => configure({ config }), /EXPO_PUBLIC_API_BASE_URL/);
  for (const value of ['http://192.168.1.7:4000', 'https://localhost:4000', 'https://192.168.1.7', 'https://user:password@example.com']) {
    process.env.EXPO_PUBLIC_API_BASE_URL = value;
    assert.throws(() => configure({ config }), /public HTTPS/);
  }
  process.env.EXPO_PUBLIC_API_BASE_URL = 'https://ustadji.example.com';
  assert.equal(configure({ config }), config);
  delete process.env.EXPO_PUBLIC_API_BASE_URL;
  process.env.EAS_BUILD_PROFILE = 'development';
  assert.equal(configure({ config }), config);
  process.env.USTADJI_REQUIRE_HOSTED_API = '1';
  assert.throws(() => configure({ config }), /EXPO_PUBLIC_API_BASE_URL/);
  console.log('PASS: cloud builds reject missing/insecure API configuration; local development remains available.');
} finally { process.env = original; }
