import { defineConfig } from 'vitest/config';

// Pure-function rules live in src/utils and run in plain Node. Coverage is a merge gate only for the
// rules whose mistakes lose or leak data (D-030); everything else is reported without blocking.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'supabase/tests/**/*.test.ts'],
    // Production loads English and German on demand. Tests read them up front.
    setupFiles: ['./src/i18n/preloadLocales.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text'],
      include: ['src/utils/**/*.ts'],
      exclude: ['src/**/*.test.ts'],
      thresholds: {
        'src/utils/sharedPlay.ts': { branches: 100 },
        'src/utils/sharePayload.ts': { branches: 100 },
        'src/utils/shareLink.ts': { branches: 100 },
        'src/utils/shareImport.ts': { branches: 100 },
        'src/utils/backupImport.ts': { branches: 100 },
        'src/utils/analyticsEvents.ts': { branches: 100 },
        'src/utils/apiOrigin.ts': { branches: 100 },
        'src/utils/nativeShell.ts': { branches: 100 },
        'src/utils/nativeMonetization.ts': { branches: 100 },
        'src/utils/omitNativeMonetization.ts': { branches: 100 },
        'src/utils/memoryCard.ts': { branches: 100 },
        'src/utils/thumbnail.ts': { branches: 100 },
        'src/utils/ageGate.ts': { branches: 100 },
        'src/utils/termsNotice.ts': { branches: 100 },
        'src/utils/scanRecognition.ts': { branches: 100 },
        'src/utils/geminiDirect.ts': { branches: 100 },
        'src/utils/geminiKeyText.ts': { branches: 100 },
        'src/utils/googleIdentity.ts': { branches: 100 },
        'src/utils/ownerAccount.ts': { branches: 100 },
        'src/utils/catalogDraft.ts': { branches: 100 },
        'src/utils/adminGate.ts': { branches: 100 },
        'src/utils/adminRecords.ts': { branches: 100 },
        'src/utils/cloudSession.ts': { branches: 100 },
        'src/utils/subjectHash.ts': { branches: 100 },
        'src/utils/scanQuota.ts': { branches: 100 }
      }
    }
  }
});
