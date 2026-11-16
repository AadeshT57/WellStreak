import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

// Local only. Production, Vercel and the test runner supply their own environment
// and must not pick up a developer's .env.local. Shell variables and dev:memory
// win over files. Inside the files, .env.local wins over .env.
if (process.env.NODE_ENV !== 'production' && process.env.NODE_ENV !== 'test' && !process.env.VERCEL) {
  const dotenv = await import('dotenv');
  const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const fromFiles = {};
  for (const name of ['.env', '.env.local']) {
    const file = path.join(backendRoot, name);
    if (!existsSync(file)) continue;
    Object.assign(fromFiles, dotenv.parse(readFileSync(file)));
  }
  for (const [key, value] of Object.entries(fromFiles)) {
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

const optional = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() !== '' ? v.trim() : undefined));

const durationPattern = /^\d+\s*(ms|s|m|h|d)?$/;

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(5000),
    CLIENT_URL: z.string().min(1).default('http://localhost:5173'),
    MONGODB_URI: optional,
    JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
    JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
    QR_TOKEN_SECRET: z.string().min(32, 'QR_TOKEN_SECRET must be at least 32 characters'),
    ACCESS_TOKEN_EXPIRES_IN: z.string().regex(durationPattern).default('15m'),
    REFRESH_TOKEN_EXPIRES_IN: z.string().regex(durationPattern).default('7d'),
    COOKIE_DOMAIN: optional,
    COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),
    CLOUDINARY_CLOUD_NAME: optional,
    CLOUDINARY_API_KEY: optional,
    CLOUDINARY_API_SECRET: optional,
    EMAIL_PROVIDER: z.enum(['brevo', 'resend', 'console']).default('console'),
    BREVO_API_KEY: optional,
    RESEND_API_KEY: optional,
    EMAIL_FROM: z.string().default('WellStreak <no-reply@example.com>'),
    CRON_SECRET: optional,
    GOOGLE_CLIENT_ID: optional,
    GOOGLE_CLIENT_SECRET: optional,
    // Defaults to <first CLIENT_URL>/api/v1/auth/google/callback (works through the /api rewrite and Vite proxy).
    GOOGLE_REDIRECT_URI: optional,
  })
  .superRefine((cfg, ctx) => {
    const issue = (path, message) => ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });
    if (cfg.NODE_ENV !== 'test' && !cfg.MONGODB_URI) issue('MONGODB_URI', 'MONGODB_URI is required');
    if (cfg.EMAIL_PROVIDER === 'brevo' && !cfg.BREVO_API_KEY) issue('BREVO_API_KEY', 'Required when EMAIL_PROVIDER=brevo');
    if (cfg.EMAIL_PROVIDER === 'resend' && !cfg.RESEND_API_KEY) issue('RESEND_API_KEY', 'Required when EMAIL_PROVIDER=resend');
    if (cfg.NODE_ENV === 'production') {
      if (cfg.EMAIL_PROVIDER === 'console') issue('EMAIL_PROVIDER', 'console provider is not allowed in production');
      if (!cfg.CRON_SECRET) issue('CRON_SECRET', 'CRON_SECRET is required in production');
      if (cfg.JWT_ACCESS_SECRET === cfg.JWT_REFRESH_SECRET) issue('JWT_REFRESH_SECRET', 'Access and refresh secrets must differ');
    }
    if (Boolean(cfg.GOOGLE_CLIENT_ID) !== Boolean(cfg.GOOGLE_CLIENT_SECRET)) {
      issue('GOOGLE_CLIENT_SECRET', 'Set both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, or neither');
    }
    if (cfg.COOKIE_SAMESITE === 'none' && cfg.NODE_ENV === 'development') {
      issue('COOKIE_SAMESITE', 'SameSite=None requires HTTPS; use lax for local development');
    }
  });

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
  throw new Error(`Invalid environment configuration:\n${details}`);
}

const cfg = parsed.data;

export function parseDuration(value) {
  const match = String(value).trim().match(/^(\d+)\s*(ms|s|m|h|d)?$/);
  if (!match) throw new Error(`Invalid duration: ${value}`);
  const n = Number(match[1]);
  const unit = match[2] || 's';
  const factor = { ms: 1, s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }[unit];
  return n * factor;
}

const clientOrigins = cfg.CLIENT_URL.split(',')
  .map((o) => o.trim().replace(/\/$/, ''))
  .filter(Boolean);

/** Vite often moves off 5173 when that port is taken. Development accepts any loopback origin. */
export function isAllowedClientOrigin(origin) {
  if (!origin) return false;
  if (clientOrigins.includes(origin)) return true;
  if (cfg.NODE_ENV !== 'development') return false;
  try {
    const { protocol, hostname } = new URL(origin);
    const loopback = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
    return loopback && (protocol === 'http:' || protocol === 'https:');
  } catch {
    return false;
  }
}

export const env = Object.freeze({
  ...cfg,
  isProduction: cfg.NODE_ENV === 'production',
  isTest: cfg.NODE_ENV === 'test',
  clientOrigins,
  appUrl: clientOrigins[0],
  accessTokenTtlMs: parseDuration(cfg.ACCESS_TOKEN_EXPIRES_IN),
  refreshTokenTtlMs: parseDuration(cfg.REFRESH_TOKEN_EXPIRES_IN),
  cloudinaryEnabled: Boolean(cfg.CLOUDINARY_CLOUD_NAME && cfg.CLOUDINARY_API_KEY && cfg.CLOUDINARY_API_SECRET),
  googleEnabled: Boolean(cfg.GOOGLE_CLIENT_ID && cfg.GOOGLE_CLIENT_SECRET),
  googleRedirectUri: cfg.GOOGLE_REDIRECT_URI || `${clientOrigins[0]}/api/v1/auth/google/callback`,
});
