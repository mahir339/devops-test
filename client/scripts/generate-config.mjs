#!/usr/bin/env node
// Renders an app's runtime config.json at DEPLOY time (or before `ng serve` for local development).
//
//   node scripts/generate-config.mjs --app <devops-client|admin-portal> [--out <path/to/config.json>]
//
// Reads API_BASE_URL and APP_ENVIRONMENT from the environment (or from client/.env, real
// environment variables win). Exits non-zero when they are missing or invalid.
// Without --out it writes to the app's public folder (used by `npm start`).

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REQUIRED_VARIABLES, parseArgs, parseEnvFile, resolveConfig } from './config-validation.mjs';

const clientRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const envFile = join(clientRoot, '.env');

const args = parseArgs(process.argv.slice(2));
if (args.error) {
  console.error(`ERROR: ${args.error}\nUsage: node scripts/generate-config.mjs --app <devops-client|admin-portal> [--out <file>]`);
  process.exit(2);
}

const fileEnv = existsSync(envFile) ? parseEnvFile(readFileSync(envFile, 'utf8')) : {};
const { config, missing, invalid, warnings } = resolveConfig(process.env, fileEnv);

if (missing.length || invalid.length) {
  const lines = ['', `ERROR: cannot render config.json for ${args.app}.`];
  if (missing.length) {
    lines.push('', 'Missing or empty environment variables:', ...missing.map((v) => `  - ${v}`));
  }
  if (invalid.length) {
    lines.push('', 'Invalid values:', ...invalid.map((v) => `  - ${v}`));
  }
  lines.push(
    '',
    `Required: ${Object.keys(REQUIRED_VARIABLES).join(', ')}`,
    'Set them as environment variables, or create client/.env for local development (see .env.example).',
    '',
  );
  console.error(lines.join('\n'));
  process.exit(1);
}

for (const warning of warnings) console.warn(`WARNING: ${warning}`);

// A relative --out is resolved from the current directory; the default is relative to client/.
const outFile = process.argv.includes('--out') ? resolve(args.out) : join(clientRoot, args.out);
mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, `${JSON.stringify(config, null, 2)}\n`);
console.log(`Rendered ${outFile} for ${args.app}${existsSync(envFile) ? ' (using .env + environment)' : ''}:`);
for (const [key, value] of Object.entries(config)) {
  console.log(`  ${key}: ${value}`);
}
