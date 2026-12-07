// @ts-check
const { defineConfig } = require('eslint/config');
const rootConfig = require('../../eslint.config.js');

// Same rules as the store app (component selectors use the "app" prefix).
module.exports = defineConfig([...rootConfig]);
