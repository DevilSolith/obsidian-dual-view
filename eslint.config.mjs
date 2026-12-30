import { builtinRules } from 'eslint/use-at-your-own-risk';
import tseslint from 'typescript-eslint';
import { eslintBaseline } from './eslint-baseline.mjs';
export default [
    { ignores: ['dist/**', 'main.js'] },
    ...eslintBaseline({ builtinRules, tseslint, envFiles: ['src/config/env.ts', 'tests/browser.config.mjs'] }),
];
