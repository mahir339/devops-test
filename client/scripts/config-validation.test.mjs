import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseArgs, parseEnvFile, resolveConfig, validateEnvironment, validateUrl } from './config-validation.mjs';

const ALL_SET = { API_BASE_URL: 'https://api.example.com/gateway//', APP_ENVIRONMENT: 'staging' };

describe('validateUrl', () => {
  it('accepts localhost, IPs, domains, ports and paths', () => {
    for (const url of ['http://localhost:5000', 'http://127.0.0.1', 'https://api.example.com/gw', 'http://gw:8080/']) {
      assert.equal(validateUrl(url), null, url);
    }
  });

  it('rejects relative, non-http and malformed values', () => {
    for (const url of ['localhost:5000', '/api', 'ftp://host', 'http://', 'https://host/path?x=1', 'http://user:pw@host']) {
      assert.notEqual(validateUrl(url), null, url);
    }
  });
});

describe('validateEnvironment', () => {
  it('accepts only known environment names', () => {
    assert.equal(validateEnvironment('production'), null);
    assert.match(validateEnvironment('prod'), /development, staging, production/);
  });
});

describe('parseEnvFile', () => {
  it('parses KEY=VALUE lines, comments, quotes and export', () => {
    const parsed = parseEnvFile('# comment\nA=1\r\nexport B = "two"\n\nC=\'three\'\nnot a line\n');
    assert.deepEqual(parsed, { A: '1', B: 'two', C: 'three' });
  });
});

describe('resolveConfig', () => {
  it('builds config.json values and strips trailing slashes', () => {
    const { config, missing, invalid, warnings } = resolveConfig(ALL_SET);
    assert.deepEqual(config, { apiBaseUrl: 'https://api.example.com/gateway', environment: 'staging' });
    assert.deepEqual([missing, invalid, warnings], [[], [], []]);
  });

  it('lists every missing or empty variable', () => {
    assert.deepEqual(resolveConfig({ API_BASE_URL: '   ' }).missing, ['API_BASE_URL', 'APP_ENVIRONMENT']);
  });

  it('reports invalid values', () => {
    const { invalid } = resolveConfig({ API_BASE_URL: 'gateway:5000', APP_ENVIRONMENT: 'qa' });
    assert.equal(invalid.length, 2);
    assert.match(invalid[0], /^API_BASE_URL=/);
    assert.match(invalid[1], /^APP_ENVIRONMENT=/);
  });

  it('lets real environment variables override the .env file, and empty still fails', () => {
    const fileEnv = { API_BASE_URL: 'http://from-file', APP_ENVIRONMENT: 'development' };
    assert.equal(resolveConfig({ API_BASE_URL: 'http://from-env' }, fileEnv).config.apiBaseUrl, 'http://from-env');
    assert.deepEqual(resolveConfig({ API_BASE_URL: '' }, fileEnv).missing, ['API_BASE_URL']);
  });

  it('warns about plain http in production', () => {
    const { warnings } = resolveConfig({ API_BASE_URL: 'http://gw', APP_ENVIRONMENT: 'production' });
    assert.equal(warnings.length, 1);
  });
});

describe('parseArgs', () => {
  it('requires a known --app and defaults --out to the app public folder', () => {
    assert.deepEqual(parseArgs(['--app', 'admin-portal']), {
      app: 'admin-portal',
      out: 'projects/admin-portal/public/config.json',
    });
    assert.deepEqual(parseArgs(['--app', 'devops-client', '--out', 'site/config.json']), {
      app: 'devops-client',
      out: 'site/config.json',
    });
    assert.match(parseArgs([]).error, /--app is required/);
    assert.match(parseArgs(['--app', 'shop']).error, /must be one of/);
    assert.match(parseArgs(['--app']).error, /needs a value/);
    assert.match(parseArgs(['--verbose']).error, /Unknown argument/);
  });
});
