#!/usr/bin/env node
// Fails with a clear message when a library has not been built into dist/ yet.
// The apps import the libraries from dist/ (see "paths" in tsconfig.json), so the build order is:
//   api-client -> ui-kit -> devops-client / admin-portal
//
//   node scripts/check-libs.mjs              checks api-client and ui-kit
//   node scripts/check-libs.mjs api-client   checks only the named libraries

import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const clientRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const libs = process.argv.slice(2).length ? process.argv.slice(2) : ['api-client', 'ui-kit'];
const missing = libs.filter((lib) => !existsSync(join(clientRoot, 'dist', lib, 'package.json')));

if (missing.length) {
  console.error(
    [
      '',
      `ERROR: library output not found: ${missing.map((lib) => `dist/${lib}`).join(', ')}`,
      'The apps (and ui-kit) import the libraries from dist/, so build them first:',
      '  npm run build:libs     (api-client, then ui-kit)',
      '',
    ].join('\n'),
  );
  process.exit(1);
}
