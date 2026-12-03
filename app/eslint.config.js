// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', '.expo/*', 'android/*', 'ios/*'],
  },
  {
    rules: {
      // A warning, not an error: five screens and the first scan start reading from the adapter (or a Bluetooth
      // scan) as soon as they open, and set a "busy" flag from that effect. Fetching when a
      // screen opens is what effects are for; the rest of this rule's findings have been
      // reworked, so new ones show up in CI.
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
]);
