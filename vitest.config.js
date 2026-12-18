
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],

  test: {
    // Global testing APIs
    globals: true,

    // Browser-like testing environment
    environment: "jsdom",

    // Test initialization
    setupFiles: ["./src/test/setup.js"],

    // Test file discovery
    include: ["src/**/*.{test,spec}.{js,jsx}"],

    // Test isolation and cleanup
    isolate: true,
    clearMocks: true,
    restoreMocks: true,
    mockReset: true,

    // Execution settings
    pool: "forks",
    fileParallelism: true,

    // Timeout configuration
    testTimeout: 10000,
    hookTimeout: 10000,

    // Coverage configuration
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "lcov"],
      reportsDirectory: "./coverage",
      include: ["src/**/*.{js,jsx}"],
      exclude: [
        "src/**/*.test.{js,jsx}",
        "src/**/*.spec.{js,jsx}",
        "src/test/**",
        "src/main.jsx",
      ],
      thresholds: {
        statements: 70,
        branches: 60,
        functions: 70,
        lines: 70,
      },
    },

    // Reporter configuration
    reporters: ["default"],

    // Test output
    printConsoleTrace: true,
  },
});
