/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  // jsdom defaults to customExportConditions: ['browser'], which selects
  // uuid's ESM browser build (dist/esm-browser/index.js) under pnpm.
  // ts-jest only transforms *.tsx?, not raw .js ESM — so the load fails
  // before any transform pattern can help. Forcing Node-style resolution
  // ['node','require','default'] picks uuid's CJS build instead, which
  // Node can require natively without transformation.
  testEnvironmentOptions: {
    customExportConditions: ['node', 'require', 'default'],
  },
  roots: ['<rootDir>/src', '<rootDir>/tests'],
  testMatch: ['**/__tests__/**/*.ts?(x)', '**/?(*.)+(spec|test).ts?(x)'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    // marked's package.json offers Jest its ES module only.
    '^marked$': '<rootDir>/node_modules/marked/lib/marked.umd.js',
    // @solana/spl-account-compression package.json exports point to
    // ./dist/cjs/index.js but the actual built file is at ./dist/cjs/src/index.js
    '^@solana/spl-account-compression$':
      '<rootDir>/node_modules/@solana/spl-account-compression/dist/cjs/src/index.js',
  },
  transformIgnorePatterns: ['node_modules/(?!(uuid|@noble|@solana|jayson)/)'],
  collectCoverageFrom: [
    'src/lib/**/*.{ts,tsx}',
    '!src/lib/**/*.d.ts',
    '!src/lib/**/*.test.{ts,tsx}',
  ],
  coverageThreshold: {
    global: {
      branches: 95,
      functions: 95,
      lines: 95,
      statements: 95,
    },
  },
  setupFilesAfterEnv: ['<rootDir>/tests/setup.ts'],
  // Globals for Node.js environment
  globals: {
    'ts-jest': {
      tsconfig: {
        jsx: 'react-jsx',
        esModuleInterop: true,
        allowSyntheticDefaultImports: true,
      },
    },
  },
};
