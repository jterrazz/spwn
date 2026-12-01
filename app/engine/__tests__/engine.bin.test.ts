import { describe, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';

const entry = fileURLToPath(new URL('../engine.bin.ts', import.meta.url));

describe('engine.bin', () => {
    test('runs on the pinned Bun and says so', () => {
        // Given - the entry of the engine, run by the Bun that runs this test, with an empty environment
        const run = Bun.spawnSync([process.execPath, entry], { env: {} });

        // Then - it ends well and names that Bun
        expect(run.exitCode).toBe(0);
        expect(run.stdout.toString()).toBe(`spwn engine on Bun ${Bun.version}\n`);
    });
});
