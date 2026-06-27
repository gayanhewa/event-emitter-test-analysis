/** @type {import('jest').Config} */
export default {
  // @swc/jest transpiles TypeScript (type-stripping only, no type-checking).
  transform: {
    '^.+\\.ts$': ['@swc/jest'],
  },
  // Allow importing local modules written with explicit .ts extensions.
  moduleNameMapper: {
    '^(\\.{1,2}/.*)\\.ts$': '$1',
  },
  moduleFileExtensions: ['ts', 'js', 'mjs', 'json'],
  testMatch: ['**/*.spec.ts'],
};
