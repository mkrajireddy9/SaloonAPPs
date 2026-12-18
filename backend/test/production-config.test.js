const test = require('node:test');
const assert = require('node:assert/strict');
const { productionProblems } = require('../dist/common/production-config');
const base = { DATABASE_URL: 'postgres://operator:password@db.internal/halo?sslmode=require', JWT_SECRET: 'a'.repeat(48), FRONTEND_URL: 'https://halo.test', CORS_ORIGINS: 'https://halo.test', PLATFORM_ADMIN_EMAIL: 'operator@halo.test', PLATFORM_ADMIN_PASSWORD: 'secure-admin-password', RESEND_API_KEY: 're_valid', EMAIL_FROM: 'Halo <mail@halo.test>', MEDIA_STORAGE: 'cloudinary', CLOUDINARY_CLOUD_NAME: 'halo', CLOUDINARY_API_KEY: 'valid', CLOUDINARY_API_SECRET: 'valid' };
test('production config accepts a complete offline-payment setup', () => assert.deepEqual(productionProblems(base), []));
test('production rejects fixed OTP, test admin, local storage and insecure URLs', () => {
  const errors = productionProblems({ ...base, SMS_FIXED_OTP_ENABLED: 'true', PLATFORM_ADMIN_TEST_LOGIN: 'true', MEDIA_STORAGE: 'local', FRONTEND_URL: 'http://localhost:5173' });
  assert(errors.some(error => error.includes('SMS_FIXED_OTP_ENABLED')));
  assert(errors.some(error => error.includes('PLATFORM_ADMIN_TEST_LOGIN')));
  assert(errors.some(error => error.includes('MEDIA_STORAGE')));
  assert(errors.some(error => error.includes('HTTPS')));
});
test('live payments require live keys and a signed webhook secret', () => {
  const errors = productionProblems({ ...base, PAYMENTS_ENABLED: 'true', PAYMENT_PROVIDER: 'razorpay', RAZORPAY_KEY_ID: 'rzp_test_key', RAZORPAY_KEY_SECRET: 'secret' });
  assert(errors.some(error => error.includes('RAZORPAY_WEBHOOK_SECRET')));
  assert(errors.some(error => error.includes('live provider')));
});
