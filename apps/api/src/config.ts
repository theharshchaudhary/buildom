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
  uploadDir: process.env.UPLOAD_DIR ?? './uploads',
  providerResponseHours: Number(process.env.PROVIDER_RESPONSE_HOURS ?? 24),
  corsOrigins: (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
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
if (config.isProd && config.smsProvider === 'console') {
  throw new Error('SMS_PROVIDER=console would print OTPs to logs; configure a real provider in production');
}
