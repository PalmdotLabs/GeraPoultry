// Used by Expo before Metro bundles public variables, and by the native app.
function checkPublishableKey(key) {
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key ?? '')) {
    throw new Error(
      'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY must be a Supabase publishable key.',
    );
  }
  return key;
}

function readOrigin(value, name, production) {
  if (!value) throw new Error(name + ' is not configured.');
  try {
    const url = new URL(value);
    const local = ['localhost', '127.0.0.1', '10.0.2.2', '[::1]'].includes(
      url.hostname,
    );
    if (
      url.username ||
      url.password ||
      url.pathname !== '/' ||
      url.search ||
      url.hash ||
      (url.protocol !== 'https:' &&
        !(url.protocol === 'http:' && !production && local)) ||
      value.replace(/\/$/, '') !== url.origin
    )
      throw new Error();
    return url.origin;
  } catch {
    throw new Error(
      name +
        ' must be a valid HTTP or HTTPS URL. Use an HTTPS origin without credentials, path, query or fragment. HTTP is limited to local development.',
    );
  }
}
module.exports = { checkPublishableKey, readOrigin };
