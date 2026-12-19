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

    test('a member vitest runs is left by bun test and run as pnpm runs it, and its red is the zone red', async () => {
        // Given - a zone holding a member on Node, whose tests vitest runs, beside its own suites
        const root = mkdtempSync(join(tmpdir(), 'port-zone-'));
        folders.push(root);
        lay(root, {
            'app/desktop/studio.config.ts':
                "export default { kind: 'library', platform: 'node' };\n",
            'app/engine/studio.config.ts': "export default { kind: 'cli', platform: 'bun' };\n",
        });
        const started: string[] = [];

        // When - the zone runs, bun test green and the member's vitest red
        const code = await ranZone(root, 'app', [], {
            list: async (command) => {
                started.push(command.join(' '));
                return await Promise.resolve({ code: 0, lines: [] });
            },
            run: async (command) => {
                started.push(command.join(' '));
                return await Promise.resolve(command[0] === 'pnpm' ? 1 : 0);
            },
        });

        // Then - bun test leaves the member by its path, pnpm runs its tests, and the zone ends red with its code
        const plain = started.find((one) => one.startsWith('bun ') && one.includes(' test '));
        expect(plain).toContain('--path-ignore-patterns=app/desktop/**');
        expect(plain).not.toContain('app/engine/**');
        expect(started).toContain('pnpm --filter ./app/desktop run test');
        expect(code).toBe(1);
    });

    test('a member is found whichever quotes its studio.config.ts writes the platform in', async () => {
        // Given - one member on Node written in double quotes, one in backticks, and a member on Bun
        const root = mkdtempSync(join(tmpdir(), 'port-zone-'));
        folders.push(root);
        lay(root, {
            'app/desktop/studio.config.ts':
                'export default { kind: "library", platform: "node" };\n',
            'app/engine/studio.config.ts': "export default { kind: 'cli', platform: 'bun' };\n",
            'app/menu/studio.config.ts': 'export default { kind: `library`, platform: `node` };\n',
        });
        const started: string[] = [];

        // When - the zone runs green
        await ranZone(root, 'app', [], {
            list: async () => await Promise.resolve({ code: 0, lines: [] }),
            run: async (command) => {
                started.push(command.join(' '));
                return await Promise.resolve(0);
            },
        });

        // Then - both members on Node are left by bun test and run as pnpm runs them
        const plain = started.find((one) => one.startsWith('bun ') && one.includes(' test '));
        expect([
            plain?.includes('--path-ignore-patterns=app/desktop/**'),
            plain?.includes('--path-ignore-patterns=app/menu/**'),
            plain?.includes('app/engine/**'),
        ]).toStrictEqual([true, true, false]);
        expect(started.filter((one) => one.startsWith('pnpm '))).toStrictEqual([
            'pnpm --filter ./app/desktop run test',
            'pnpm --filter ./app/menu run test',
        ]);
    });

    test('a zone that is a member vitest runs is run as pnpm runs it alone, and bun test, which would find no file there, never starts', async () => {
        // Given - the zone app/desktop, a member on Node, whose bun test would end 1 on finding no file
        const root = mkdtempSync(join(tmpdir(), 'port-zone-'));
        folders.push(root);
        lay(root, {
            'app/desktop/studio.config.ts':
                "export default { kind: 'library', platform: 'node' };\n",
        });
        const started: string[] = [];

        // When - the zone runs, its vitest green
        const code = await ranZone(root, 'app/desktop', [], {
            list: async () => await Promise.resolve({ code: 0, lines: [] }),
            run: async (command) => {
                started.push(command.join(' '));
                return await Promise.resolve(command[0] === 'pnpm' ? 0 : 1);
            },
        });

        // Then - pnpm alone ran the member's tests, and the zone is green
        expect([started, code]).toStrictEqual([['pnpm --filter ./app/desktop run test'], 0]);
    });

    test('a listing of cell suites the router refused stops the zone, and no cell is run', async () => {
        // Given - the listing ended 3
        const ran = await ranWith({ cells: 0, listing: 3, plain: 0 });

        // Then - the zone ends with that code, and `make real` never started
        expect(ran.code).toBe(3);
        expect(ran.started.some((one) => one.startsWith('make real'))).toBe(false);
    });
});
