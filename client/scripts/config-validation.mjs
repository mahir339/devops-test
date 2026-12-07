// Pure helpers used by generate-config.mjs (kept separate so they can be unit tested).

/** Apps that can be configured, and where `npm start` expects their config.json. */
export const APPS = {
  'devops-client': 'public/config.json',
  'admin-portal': 'projects/admin-portal/public/config.json',
};

export const ENVIRONMENTS = ['development', 'staging', 'production'];

/** Environment variable -> key in config.json */
export const REQUIRED_VARIABLES = {
  API_BASE_URL: 'apiBaseUrl',
  APP_ENVIRONMENT: 'environment',
};

/**
 * Parses simple KEY=VALUE lines. Blank lines and lines starting with # are ignored,
 * an optional "export " prefix is allowed, and matching surrounding quotes are removed.
 */
export function parseEnvFile(text) {
  const result = {};
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    let value = match[2].trim();
    if (value.length >= 2 && (value[0] === '"' || value[0] === "'") && value.at(-1) === value[0]) {
      value = value.slice(1, -1);
    }
    result[match[1]] = value;
  }
  return result;
}

/**
 * Returns null when the value is an absolute http(s) URL (localhost, IP or any domain,
 * optional port and path), otherwise a reason why it is not.
 */
export function validateUrl(value) {
  if (!/^https?:\/\/[^\s/?#]+/i.test(value)) {
    return 'must start with http:// or https:// followed by a host';
  }
  let url;
  try {
    url = new URL(value);
  } catch {
    return 'is not a valid URL';
  }
  if (!url.hostname) return 'has no host name';
  if (/\s/.test(value)) return 'must not contain spaces';
  if (url.username || url.password) return 'must not contain credentials';
  if (url.search || url.hash) return 'must not contain a query string or fragment';
  return null;
}

/** Returns null for a known environment name, otherwise a reason. */
export function validateEnvironment(value) {
  return ENVIRONMENTS.includes(value) ? null : `must be one of ${ENVIRONMENTS.join(', ')}`;
}

/**
 * Resolves the required variables. Real environment variables win over the .env file
 * (a variable that is set but empty counts as empty and fails).
 * Returns { config, missing, invalid, warnings }.
 */
export function resolveConfig(processEnv, fileEnv = {}) {
  const config = {};
  const missing = [];
  const invalid = [];
  const warnings = [];
  const validators = { API_BASE_URL: validateUrl, APP_ENVIRONMENT: validateEnvironment };

  for (const [variable, key] of Object.entries(REQUIRED_VARIABLES)) {
    const raw = variable in processEnv ? processEnv[variable] : fileEnv[variable];
    const value = (raw ?? '').trim();
    if (!value) {
      missing.push(variable);
      continue;
    }
    const problem = validators[variable](value);
    if (problem) {
      invalid.push(`${variable}="${value}" ${problem}`);
      continue;
    }
    config[key] = variable === 'API_BASE_URL' ? value.replace(/\/+$/, '') : value;
  }

  if (config.environment === 'production' && config.apiBaseUrl?.startsWith('http://')) {
    warnings.push('API_BASE_URL uses plain http:// in production; the access token would travel unencrypted.');
  }
  return { config, missing, invalid, warnings };
}

/** Parses `--app <name> [--out <path>]`. Returns { app, out } or { error }. */
export function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    if (flag !== '--app' && flag !== '--out') return { error: `Unknown argument "${flag}".` };
    const value = argv[i + 1];
    if (!value || value.startsWith('--')) return { error: `${flag} needs a value.` };
    args[flag.slice(2)] = value;
    i++;
  }
  if (!args.app) return { error: '--app is required.' };
  if (!(args.app in APPS)) return { error: `--app must be one of ${Object.keys(APPS).join(', ')}.` };
  return { app: args.app, out: args.out ?? APPS[args.app] };
}
