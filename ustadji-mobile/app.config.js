// Cloud APKs must use an explicitly configured HTTPS backend.
module.exports = ({ config }) => {
  const hosted = process.env.USTADJI_REQUIRE_HOSTED_API === '1' ||
    ['preview', 'production'].includes(process.env.EAS_BUILD_PROFILE);
  if (hosted) {
    let url;
    try { url = new URL(process.env.EXPO_PUBLIC_API_BASE_URL || ''); } catch {
      throw new Error('Set EXPO_PUBLIC_API_BASE_URL to the hosted HTTPS backend URL before building this APK.');
    }
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash ||
        /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[::1\])/.test(url.hostname)) {
      throw new Error('Cloud APKs require a public HTTPS API URL without embedded credentials, query, or fragment.');
    }
  }
  return config;
};
