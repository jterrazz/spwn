import { createSystem, realKernel } from '@spwn/core/engine/system';
import { background } from '@spwn/core/kernel/confirmation/context';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';

import { pipe } from '../../../infrastructure/outbound/terminal/terminal.ts';
import { choicesOf } from '../../../infrastructure/outbound/uses/composed.ts';
import { choosing } from '../__setup__/choosing.ts';
import { cleared, folder } from '../__setup__/files.ts';
import { echo } from '../__setup__/run.ts';

afterEach(cleared);

const kernel = realKernel((code) => {
    throw new Error(`the process was asked to end with ${String(code)}`);
});

const own = 'b0f1e2d3c4b5a6978-s4101-t34816';
const other = 'b0f1e2d3c4b5a6978-s4202-t34817';
const configured = 'work';

const unsaid = async () => await Promise.reject(new Error('EPERM'));
const numbered = async () => await Promise.resolve({ device: 34_816n, id: 4101 });

// value: a terminal of a computer that does not say its start, over the choices kept, each of `build`.
function terminal(kept: readonly string[], numbers: typeof numbered = numbered) {
    const home = folder();
    const state = join(home, '.local', 'state', 'spwn-next');
    const use = join(state, 'use');
    mkdirSync(use, { mode: 0o700, recursive: true });
    for (const name of kept) {
        writeFileSync(join(use, name), '{"machine":"build"}\n', { mode: 0o600 });
    }
    const system = createSystem(kernel);
    const sessions = { alive: unsaid, booted: unsaid, here: unsaid, numbers };
    const composed = choicesOf({ home, kernel, state, system: { ...system, sessions } });
    const typed = async (...args: readonly string[]) => {
        const asked: string[][] = [];
        const { errors, run } = await choosing(
            echo(asked),
            composed.uses,
            composed.terminal,
            pipe,
        );
        const exit = await run.do(background(), args);
        const sent = asked.flat().join(' ');
        return { asked: sent, exit, said: errors.said };
    };
    return { kept: () => readdirSync(use).toSorted(), typed };
}

// invariant: a terminal the system does not name is never locked out: what it says to do works, or names the file.
describe('unnamed', () => {
    test.each(['-', 'This Mac'])('use %s brings it back to This Mac', async (word) => {
        // Given - a terminal that chose a machine, beside another's choice and a configured one
        const at = terminal([own, other, configured]);

        // When - it lists, comes back, and lists again
        const before = await at.typed('plugins', 'list');
        const back = await at.typed('use', word);
        const after = await at.typed('plugins', 'list');

        // Then - it is refused by the file of its choice, then runs on This Mac, and only its own choice is gone
        const named = [own, other].map((file) => before.said.includes(file));
        expect([before.exit, before.asked, named]).toStrictEqual([1, '', [true, false]]);
        expect(back.said).toContain('it is back on This Mac and keeps no machine');
        expect([back.exit, after.exit, after.asked, after.said]).toStrictEqual([
            0,
            0,
            'plugins list',
            '',
        ]);
        expect(at.kept()).toStrictEqual([other, configured]);
    });

    test('one that chose nothing works on This Mac, whatever the others chose', async () => {
        // Given - a terminal with no choice, beside another's
        const at = terminal([other]);

        // When - it lists, and asks which machine it uses
        const listed = await at.typed('plugins', 'list');
        const bare = await at.typed('use');

        // Then - both answer
        expect([listed.exit, listed.asked, bare.exit]).toStrictEqual([0, 'plugins list', 0]);
    });

    test('a machine named is refused, since nothing could keep it', async () => {
        // Given - a terminal with no choice
        const at = terminal([]);

        // When - it chooses a machine
        const chosen = await at.typed('use', 'lab');

        // Then - it is refused, and nothing is kept
        expect(chosen.exit).toBe(1);
        expect(at.kept()).toStrictEqual([]);
    });

    test('one told by no number names every file that may be its own, and takes none', async () => {
        // Given - a terminal the system says no number of, beside two choices
        const at = terminal([own, other, configured], unsaid);

        // When - it comes back to This Mac
        const back = await at.typed('use', '-');

        // Then - it is refused by the files to remove, and none is taken from another terminal
        expect([back.exit, back.asked]).toStrictEqual([1, '']);
        expect(back.said).toContain(own);
        expect(back.said).toContain(other);
        expect(back.said).toContain('remove what is named here');
        expect(at.kept()).toStrictEqual([own, other, configured]);
    });
});
