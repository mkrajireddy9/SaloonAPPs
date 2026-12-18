const api = process.env.API_URL;
const web = process.env.WEB_URL;
if (!api || !web) throw new Error('Set API_URL and WEB_URL to the deployed HTTPS origins');
for (const value of [api,web]) if (new URL(value).protocol !== 'https:') throw new Error('Release smoke tests require HTTPS');
const checks = [
  ['API/database health', `${api}/health`, 200],
  ['anonymous appointments denied', `${api}/appointments`, 401],
  ['anonymous account deletion denied', `${api}/account/me`, 401, 'DELETE'],
  ['desktop home', web, 200],
  ['privacy policy', `${web}/privacy-policy`, 200],
  ['account deletion instructions', `${web}/delete-account`, 200],
];
(async () => {
  const results = await Promise.all(checks.map(async ([name,url,status,method]) => {
    try {
      const response = await fetch(url, { method: method || 'GET', signal: AbortSignal.timeout(20000), redirect: 'follow' });
      const secureHeaders = response.headers.get('x-content-type-options') === 'nosniff' && Boolean(response.headers.get('strict-transport-security'));
      const passed = response.status === status && secureHeaders;
      console.log(`${passed ? 'PASS' : 'FAIL'} ${name}: HTTP ${response.status}, security headers ${secureHeaders ? 'present' : 'missing'}`);
      return passed;
    } catch { console.log(`FAIL ${name}: endpoint unreachable or timed out`); return false; }
  }));
  if (results.some(value => !value)) process.exitCode = 1;
})();
