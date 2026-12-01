import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: false,
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 45000,
    globalSetup: ['./tests/helpers/globalSetup.mjs'],
    include: ['tests/**/*.test.{js,mjs}'],
    env: {
      NODE_ENV: 'test',
      TEST_DB_NAME: 'eduscholar_test',
      JWT_SECRET: process.env.JWT_SECRET || 'eduscholar_test_jwt_secret_isolated_2026',
    },
    reporters: ['verbose', 'json'],
    outputFile: {
      json: './test-reports/results.json',
    },
  },
});
