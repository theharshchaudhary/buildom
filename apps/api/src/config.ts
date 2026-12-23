/** Typed access to environment variables, read once at startup. */
function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required env var ${name}`);
  return v;
}

export const config = {
  port: Number(process.env.PORT ?? 4000),
  isProd: process.env.NODE_ENV === 'production',
  jwtAccessSecret: required('JWT_ACCESS_SECRET'),
  jwtRefreshSecret: required('JWT_REFRESH_SECRET'),
  accessTokenTtl: process.env.ACCESS_TOKEN_TTL ?? '15m',
  refreshTokenTtlDays: Number(process.env.REFRESH_TOKEN_TTL_DAYS ?? 30),
  /** Parallel requests may refresh with the same token; reuse within this window is not treated as theft. */
  refreshReuseGraceSeconds: Number(process.env.REFRESH_REUSE_GRACE_SECONDS ?? 20),
  smsProvider: (process.env.SMS_PROVIDER ?? 'console') as 'console' | 'sparrow',
  sparrowToken: process.env.SPARROW_SMS_TOKEN ?? '',
  sparrowFrom: process.env.SPARROW_SMS_FROM ?? '',
  /** Providers set up in the admin panel. The addresses only change in tests. */
  aakashUrl: process.env.AAKASH_SMS_URL ?? 'https://sms.aakashsms.com/sms/v3/send',
  googleTokenUrl: process.env.GOOGLE_TOKEN_URL ?? 'https://oauth2.googleapis.com/token',
  fcmUrl: process.env.FCM_URL ?? 'https://fcm.googleapis.com',
  /** Stand-ins for eSewa and Khalti in tests. Empty means the real ones. */
  esewaUrl: process.env.ESEWA_URL ?? '',
  khaltiUrl: process.env.KHALTI_URL ?? '',
  /** https://… of this API without a slash at the end. Worked out from the request when empty. */
  publicUrl: process.env.PUBLIC_URL ?? '',
  /**
   * DEMO ONLY: lets a production deployment use console SMS and hand the OTP code
   * back to the app, for testing with friends before an SMS provider exists.
   * Anyone can then sign up with any number. Never enable for a public launch.
   */
  demoAllowConsoleOtp: process.env.DEMO_ALLOW_CONSOLE_OTP === 'true',
  uploadDir: process.env.UPLOAD_DIR ?? './uploads',
  corsOrigins: (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  login: { maxFailures: 10, lockMinutes: 15 },
  otp: {
    ttlMinutes: 10,
    maxAttempts: 5,
    resendCooldownSeconds: 60,
    maxPerHour: 5,
  },
};

if (config.isProd && config.jwtAccessSecret.startsWith('dev-')) {
  throw new Error('Refusing to start in production with dev JWT secrets');
}
if (config.isProd && config.smsProvider === 'console' && !config.demoAllowConsoleOtp) {
  throw new Error(
    'SMS_PROVIDER=console would print OTPs to logs; configure a real provider in production ' +
      '(or set DEMO_ALLOW_CONSOLE_OTP=true for a private test deployment).',
  );
}
if (config.isProd && config.demoAllowConsoleOtp) {
  console.warn('[security] DEMO_ALLOW_CONSOLE_OTP is on: OTP codes are returned to clients. Test deployments only.');
}
