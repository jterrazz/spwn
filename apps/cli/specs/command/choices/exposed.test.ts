import { createSystem, realKernel } from '@spwn/core/engine/system';
import { background } from '@spwn/core/kernel/confirmation/context';
import { chmodSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';

import { pipe } from '../../../infrastructure/outbound/terminal/terminal.ts';
import { choicesOf } from '../../../infrastructure/outbound/uses/composed.ts';
import { choosing } from '../__setup__/choosing.ts';
import { cleared, folder, permissions } from '../__setup__/files.ts';
import { echo } from '../__setup__/run.ts';

afterEach(cleared);

const kernel = realKernel((code) => {
    throw new Error(`the process was asked to end with ${String(code)}`);
});

// value: the terminal `t1`, which uses `build`, renamed `forge` when it is said to be, over a folder and files of
// the modes given.
function over(modes: { readonly file: number; readonly folder: number }, renamed = false) {
    const home = folder();
    const state = join(home, '.local', 'state', 'spwn-next');
    const use = join(state, 'use');
    mkdirSync(use, { mode: 0o700, recursive: true });
    const file = join(use, 't1');
    writeFileSync(file, '{"machine":"build"}\n');
    chmodSync(file, renamed ? 0o600 : modes.file);
    if (renamed) {
        writeFileSync(join(use, 'renamed.json'), '{"build":"forge"}\n');
        chmodSync(join(use, 'renamed.json'), modes.file);
    }
    chmodSync(use, modes.folder);
    const { uses } = choicesOf({ home, kernel, state, system: createSystem(kernel) });
    const typed = async (...args: readonly string[]) => {
        const asked: string[][] = [];
        const { errors, run } = await choosing(echo(asked), uses, 't1', pipe);
        const exit = await run.do(background(), args);
        return { asked: asked.flat().join(' '), exit, said: errors.said };
    };
    return { modes: () => [permissions(use), permissions(file)], typed };
}

const written = [
    { file: 0o600, folder: 0o770, of: 'in a folder its group writes' },
    { file: 0o600, folder: 0o702, of: 'in a folder any account writes' },
    { file: 0o660, folder: 0o750, of: 'its group writes' },
    { file: 0o606, folder: 0o755, of: 'any account writes' },
];

// invariant: a terminal follows a choice no other account can write, so none sends its commands to another machine.
describe('exposed', () => {
    test.each(written)('a choice $of is refused, and use - closes it', async (modes) => {
        // Given - a terminal whose choice another account can write
        const at = over(modes);

        // When - it lists, comes back to This Mac, and lists again
        const before = await at.typed('plugins', 'list');
        const back = await at.typed('use', '-');
        const after = await at.typed('plugins', 'list');

        // Then - it is refused, then runs on This Mac
        expect([before.exit, before.asked]).toStrictEqual([1, '']);
        expect(before.said).toContain('use -');
        expect([back.exit, after.exit, after.asked]).toStrictEqual([0, 0, 'plugins list']);
    });

    test.each([
        { file: 0o644, folder: 0o755, of: 'others only read' },
        { file: 0o666, folder: 0o700, of: 'in a folder no other account enters' },
    ])('a choice $of is followed, and closed at the next one', async (modes) => {
        // Given - a terminal whose choice no other account can write
        const at = over(modes);

        // When - it lists, then chooses again
        const { asked } = await at.typed('plugins', 'list');
        const { exit } = await at.typed('use', 'This Mac');

        // Then - it ran on its machine, and the folder and the file are the owner's alone
        expect([asked, exit]).toStrictEqual(['plugins list --on build', 0]);
        expect(at.modes()).toStrictEqual([0o700, 0o600]);
    });

    test('a rename another account can write is not followed', async () => {
        // Given - a terminal that uses `build`, and a rename any account can write
        const at = over({ file: 0o666, folder: 0o755 }, true);

        // When - it lists
        const { asked } = await at.typed('plugins', 'list');

        // Then - it runs on the machine by the name it chose
        expect(asked).toBe('plugins list --on build');
    });
});
