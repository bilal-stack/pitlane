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
      // Warnings for now, not errors: these React Compiler rules flag two patterns the app uses
      // on purpose in about fifteen places. A screen that starts loading in an effect sets a
      // "busy" flag there, and the live timers read Date.now() while rendering. Each is to be
      // reworked, a screen at a time; until then CI shows them without failing.
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/purity': 'warn',
      // The graph keeps its sample buffer in a ref and reads it while drawing.
      'react-hooks/refs': 'warn',
    },
  },
]);
