import 'dotenv/config';

const DEFAULT_DEV_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:5174'
];

function normalizeOrigin(value) {
  return String(value || '')
    .trim()
    .replace(/\/+$/, '');
}

function parseOriginList(raw) {
  return String(raw || '')
    .split(',')
    .map(normalizeOrigin)
    .filter(Boolean);
}

function parseOptionalBoolean(value) {
  if (value === undefined || value === null || value === '') return undefined;
  const normalized = String(value).trim().toLowerCase();
  if (normalized === 'true' || normalized === '1') return true;
  if (normalized === 'false' || normalized === '0') return false;
  return undefined;
}

const NODE_ENV = process.env.NODE_ENV || 'development';
const isProduction = NODE_ENV === 'production';

// Combine CORS_ORIGINS and FRONTEND_URL from .env (deduplicated & normalized)
const envOrigins = [
  ...parseOriginList(process.env.CORS_ORIGINS),
  ...parseOriginList(process.env.FRONTEND_URL)
];

const allowedOrigins = Array.from(
  new Set(
    envOrigins.length > 0
      ? envOrigins
      : (isProduction ? [] : DEFAULT_DEV_ORIGINS)
  )
);

const corsAllowAll = parseOptionalBoolean(process.env.CORS_ALLOW_ALL) === true;

const primaryFrontendUrl =
  parseOriginList(process.env.FRONTEND_URL)[0] ||
  allowedOrigins[0] ||
  '';

const COOKIE_NAME = process.env.COOKIE_NAME?.trim() || 'skytracker_admin';
const COOKIE_DOMAIN = process.env.COOKIE_DOMAIN?.trim() || undefined;
const COOKIE_SECURE_OVERRIDE = parseOptionalBoolean(process.env.COOKIE_SECURE);
const COOKIE_SAME_SITE_OVERRIDE = process.env.COOKIE_SAME_SITE?.trim().toLowerCase() || undefined;
const TOKEN_LIFETIME_MS = 8 * 60 * 60 * 1000;

function isHttpsRequest(req) {
  if (!req) return isProduction;
  if (req.secure) return true;
  const forwardedProto = req.headers?.['x-forwarded-proto'];
  if (typeof forwardedProto === 'string') {
    return forwardedProto.split(',')[0].trim().toLowerCase() === 'https';
  }
  return isProduction;
}

function isCrossOriginRequest(req) {
  const originHeader = req?.headers?.origin;
  const hostHeader = req?.get?.('host') || req?.headers?.host;
  if (!originHeader || !hostHeader) return false;
  try {
    const originHost = new URL(originHeader).host.toLowerCase();
    return originHost !== hostHeader.toLowerCase();
  } catch {
    return false;
  }
}

export function isOriginAllowed(origin) {
  if (!origin) return true;
  if (corsAllowAll) return true;
  const normalized = normalizeOrigin(origin);
  return allowedOrigins.includes(normalized);
}

export function getCookieOptions(req) {
  const secure =
    COOKIE_SECURE_OVERRIDE !== undefined
      ? COOKIE_SECURE_OVERRIDE
      : isHttpsRequest(req);

  let sameSite = COOKIE_SAME_SITE_OVERRIDE;
  if (!sameSite) {
    // Cross-origin requests over HTTPS require SameSite=None; Secure so cookies are sent
    sameSite = secure && isCrossOriginRequest(req) ? 'none' : 'lax';
  }

  // Browsers reject SameSite=None without Secure=true
  if (sameSite === 'none' && !secure) {
    sameSite = 'lax';
  }

  const options = {
    httpOnly: true,
    secure,
    sameSite,
    maxAge: TOKEN_LIFETIME_MS,
    path: '/'
  };

  if (COOKIE_DOMAIN) {
    options.domain = COOKIE_DOMAIN;
  }

  return options;
}

export function getClearCookieOptions(req) {
  const { maxAge: _maxAge, ...clearOpts } = getCookieOptions(req);
  return clearOpts;
}

const appConfig = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: NODE_ENV,
  isProduction,
  allowedOrigins,
  corsAllowAll,
  primaryFrontendUrl,
  cookieName: COOKIE_NAME,
  tokenLifetimeMs: TOKEN_LIFETIME_MS
};

export default appConfig;
