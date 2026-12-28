import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../../kernel/confirmation/context.ts';
import type { InstalledIf } from '../../../../../plugin/manifest.ts';
import { roots, shell, world } from '../../../__tests__/plugin/shell.ts';
import { inWorld } from '../../../__tests__/plugin/store.ts';
import { foreseeHeld } from '../../../internal/application/foreseeing.ts';
import { installedOn } from '../../../internal/application/held.ts';
import { readsOf } from '../../../internal/application/reads.ts';

const signs: readonly InstalledIf[] = [
    { path: ['~/here'] },
    { path: ['~/a folder'] },
    { path: ['~/gone'] },
    { path: ['/bin/sh'] },
    { path: ['/no/such/path'] },
    { path: ['~/-e'] },
    { path: ['~/$(touch ran)'] },
    { path: ['~/*'] },
    { command: '-v' },
    { command: 'cd' },
    { command: 'git' },
    { command: 'no-such-program' },
    { command: '$(touch "$HOME/ran")' },
];

// value: a machine whose every command is run by this computer's own shell, in the home given.
function real(home: string) {
    const dev = inWorld('linux', { beside: new Map(), store: false });
    const { run } = shell(home, '/usr/bin:/bin');
    const ran: string[][] = [];
    Object.defineProperty(dev, 'run', {
        value: async (...given: Parameters<typeof run>) => {
            ran.push(given.slice(1).map(String));
            return await run(...given);
        },
    });
    return { dev, ran };
}

describe('shell', () => {
    afterEach(() => {
        for (const root of roots.splice(0)) {
            rmSync(root, { force: true, recursive: true });
        }
    });

    // invariant: the probes asked in one run of a real shell answer what each answers alone, a path with a space and a
    // name that reads as a command among them, which is never run.
    test('the signs of a plan asked together answer as each asked alone', async () => {
        // Given - a home that holds a file and a folder whose name has a space
        const { home } = world();
        writeFileSync(join(home, 'here'), '');
        mkdirSync(join(home, 'a folder'));
        writeFileSync(join(home, '-e'), '');
        const [together, alone] = [real(home), real(home)];

        // When - each sign is asked, foreseen or not
        const reads = readsOf(background(), together.dev);
        await foreseeHeld(background(), reads, {
            library: {
                pack: async () => await Promise.resolve([]),
                plugin: async (_context, name) =>
                    await Promise.resolve([
                        {
                            app: { 'installed-if': signs[Number(name)] ?? {} },
                            internal: false,
                            summary: 'One.',
                        } as const,
                        true,
                        '',
                        '',
                    ]),
                plugins: async () => await Promise.resolve([]),
            },
            system: { families: ['debian', 'linux'], os: 'linux', ways: ['apt'] },
            wanted: signs.map((_, at) => String(at)),
        });
        const [one, other]: boolean[][] = [[], []];
        for (const sign of signs) {
            one?.push(await installedOn(background(), sign, reads.machine));
            other?.push(await installedOn(background(), sign, alone.dev));
        }

        // Then - the same answers, from one run and from one each
        expect(one).toStrictEqual(other ?? []);
        expect(one?.slice(0, 6)).toStrictEqual([true, true, false, true, false, true]);
        expect(alone.ran).toHaveLength(signs.length);
        expect(together.ran.length).toBeLessThan(4);
        expect(existsSync(join(home, 'ran'))).toBe(false);
    });
});
