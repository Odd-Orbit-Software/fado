import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    globalSetup: ["test/global-setup.ts"],
    // The tests use one database, so the test files run one after the other.
    fileParallelism: false,
  },
});
