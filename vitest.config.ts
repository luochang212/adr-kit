import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    // Git-spawning tests exceed the 5s default when 20 workers run in
    // parallel on a loaded machine; the 5s budget made the suite flaky.
    testTimeout: 20_000,
    // Git 2.55 detaches `maintenance run --auto` after `git commit`, which
    // writes temp files under .git/objects while a test removes its temp
    // repository, failing cleanup with ENOTEMPTY. Test repos need no upkeep.
    env: {
      GIT_CONFIG_COUNT: '1',
      GIT_CONFIG_KEY_0: 'maintenance.auto',
      GIT_CONFIG_VALUE_0: 'false'
    },
    coverage: {
      include: ['src/**/*.ts'],
      reporter: ['text', 'html']
    }
  }
});
