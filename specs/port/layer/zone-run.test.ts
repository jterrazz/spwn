import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { cellReport, ranZone } from '../__setup__/zone-run.ts';
import { lay } from './__setup__/junit.ts';

const folders: string[] = [];

afterAll(() => {
    for (const folder of folders) {
        rmSync(folder, { force: true, recursive: true });
    }
});

// value: a clone holding the report of the cells of an earlier run, and the commands one run of a zone started, each
// answered as the test says: the codes of the router's plain run, of the listing of its cell suites, and of `make real`.
async function ranWith(codes: {
    readonly cells: number;
    readonly listing: number;
    readonly plain: number;
}): Promise<{
    readonly code: number;
    readonly started: readonly string[];
    readonly stale: boolean;
}> {
    const root = mkdtempSync(join(tmpdir(), 'port-zone-'));
    folders.push(root);
    lay(root, { [cellReport]: '<testcase name="testStale" />' });
    const started: string[] = [];
    const code = await ranZone(root, 'core/one', ['--bail'], {
        list: async (command) => {
            started.push(command.join(' '));
            return await Promise.resolve({ code: codes.listing, lines: ['core/one/a.spec.ts'] });
        },
        run: async (command) => {
            started.push(command.join(' '));
            return await Promise.resolve(command[0] === 'make' ? codes.cells : codes.plain);
        },
    });
    return { code, started, stale: existsSync(join(root, cellReport)) };
}

describe('zone run', () => {
    test("a refused cell run is the zone's red, and the report of an earlier run is gone before it", async () => {
        // Given - bun test green, a cell suite listed, `make real` refused, and a stale report of cells in the clone
        const ran = await ranWith({ cells: 2, listing: 0, plain: 0 });

        // Then - the zone ends red with the refusal's code, and no cell passed on the strength of the stale report
        expect([ran.code, ran.stale]).toStrictEqual([2, false]);
        expect(ran.started.some((one) => one.startsWith('make real'))).toBe(true);
    });

    test("a red plain run is the zone's red whatever the cells did", async () => {
        // Given - bun test red, the cells green
        const ran = await ranWith({ cells: 0, listing: 0, plain: 1 });

        // Then - the plain run's code
        expect(ran.code).toBe(1);
    });

    test('a listing of cell suites the router refused stops the zone, and no cell is run', async () => {
        // Given - the listing ended 3
        const ran = await ranWith({ cells: 0, listing: 3, plain: 0 });

        // Then - the zone ends with that code, and `make real` never started
        expect(ran.code).toBe(3);
        expect(ran.started.some((one) => one.startsWith('make real'))).toBe(false);
    });
});
