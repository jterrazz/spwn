import { mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, test } from 'vitest';

// value: the shipped command line's entry, run by the Bun that runs the proof.
const entry = fileURLToPath(new URL('../../../spwn.bin.ts', import.meta.url));

// value: the folders the proofs made.
const made: string[] = [];

function folderOf(): string {
    const folder = mkdtempSync(join(tmpdir(), 'spwn-cli-'));
    made.push(folder);
    return folder;
}

afterEach(() => {
    for (const folder of made.splice(0)) {
        rmSync(folder, { force: true, recursive: true });
    }
});

describe('path', () => {
    // invariant: the doctor judges the PATH of the terminal that asks it: a terminal whose PATH holds no program named
    // spwn-next is told so, one whose PATH holds it first is not.
    test.each([{ end: [] }, { end: ['--'] }])(
        'the doctor of Spwn closed judges the PATH before the end of the options %#',
        async ({ end }) => {
            // Given - a home with no engine, a folder holding no spwn-next, and one holding it
            const home = folderOf();
            const empty = folderOf();
            const holding = folderOf();
            symlinkSync(process.execPath, join(holding, 'spwn-next'));

            // When - the doctor is asked as data from a terminal searching each folder
            const checks = [];
            for (const path of [empty, holding]) {
                const done = Bun.spawn([process.execPath, entry, 'doctor', '--json', ...end], {
                    env: { HOME: home, PATH: path },
                    stderr: 'ignore',
                    stdin: 'ignore',
                    stdout: 'pipe',
                });
                const [, answered] = await Promise.all([
                    done.exited,
                    new Response(done.stdout).text(),
                ]);
                checks.push(
                    [...answered.matchAll(/"check":"(?<check>[^"]*)"/gu)].map(
                        (found) => found.groups?.check,
                    ),
                );
            }

            // Then - the PATH with no spwn-next is said, and the one that holds it is not
            expect(checks).toStrictEqual([['install', 'open'], ['open']]);
        },
    );

    // invariant: the terminal's PATH reaches the doctor alone: of every file of the product, only the command line's
    // composition root takes it from K-01's adapter.
    test("the terminal's PATH is taken from the adapter by the command line's composition root alone", async () => {
        // Given - every TypeScript file of the product, its proofs left out
        const root = fileURLToPath(new URL('../../../../../', import.meta.url));
        const takers: string[] = [];
        for await (const file of new Bun.Glob('{apps,packages}/**/*.ts').scan({ cwd: root })) {
            if (/(?:^|\/)(?:specs|__tests__|node_modules|\.artifacts)\//u.test(file)) {
                continue;
            }
            // When - each is read for the adapter's reader of the PATH
            const text = await Bun.file(join(root, file)).text();
            if (text.includes('terminalPath')) {
                takers.push(file);
            }
        }

        // Then - the adapter, its brick's composition and the command line's root alone name it
        expect(takers.toSorted()).toStrictEqual([
            'apps/cli/spwn.bin.ts',
            'packages/core/engine/engine/composition.ts',
            'packages/core/engine/engine/internal/infrastructure/process/environment.ts',
        ]);
    });
});
