import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const entry = fileURLToPath(new URL('../engine.bin.ts', import.meta.url));
const pinned = readFileSync(new URL('../../../.bun-version', import.meta.url), 'utf8').trim();

describe('engine.bin', () => {
    test('runs on the pinned Bun and says so', () => {
        // Given - the entry of the engine, run by the Bun that runs this test, with an empty environment
        const run = Bun.spawnSync([process.execPath, entry], { env: {} });

        // Then - it ends well and names the Bun .bun-version pins
        expect(run.exitCode).toBe(0);
        expect(run.stdout.toString()).toBe(`spwn engine on Bun ${pinned}\n`);
    });
});
