import { background } from '@spwn/core/kernel/confirmation/context';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';

import { closed } from '../../../application/gateway/engine.ts';
import { pipe } from '../../../infrastructure/outbound/terminal/terminal.ts';
import { Folder } from '../../../infrastructure/outbound/uses/uses.ts';
import { choosing } from '../__setup__/choosing.ts';
import { cleared, folder, opened } from '../__setup__/files.ts';
import { echo, refusing } from '../__setup__/run.ts';

afterEach(cleared);

const place = '.local/state/spwn-next/use/t1';

// value: a home whose terminal `t1` keeps the bytes given as its choice.
function keeping(bytes: string | Uint8Array): { readonly choices: Folder; readonly file: string } {
    const home = folder();
    const file = join(home, place);
    mkdirSync(join(file, '..'), { mode: 0o700, recursive: true });
    writeFileSync(file, bytes, { mode: 0o600 });
    const state = join(home, '.local', 'state', 'spwn-next');
    return { choices: new Folder({ home, open: opened, state }), file };
}

// value: what a command typed in `t1` ended with, what it said, and what the engine was asked.
async function typed(choices: Folder, ...args: readonly string[]) {
    const asked: string[][] = [];
    const { errors, run } = await choosing(echo(asked), choices, 't1', pipe);
    const exit = await run.do(background(), args);
    return { asked: asked.flat().join(' '), exit, said: errors.said };
}

const shapes: readonly (readonly [string, string | Uint8Array])[] = [
    ['cut short', '{"machine":"build","since":"2026-11-3'],
    ['empty', ''],
    ['of blanks', ' \n'],
    ['of zeros', new Uint8Array(64)],
    ['of bytes that are no text', new Uint8Array([0x7b, 0xff, 0xfe, 0x7d])],
    ['not JSON', 'machine: build\n'],
    ['a list', '["build"]\n'],
    ['a text', '"build"\n'],
    ['nothing', 'null\n'],
    ['a number', '7\n'],
    ['of a machine that is no text', '{"machine":7}\n'],
    ['of a machine that is nothing', '{"machine":null}\n'],
    ['of one before that is no text', '{"machine":"build","before":["lab"]}\n'],
    ['of a time that is no text', '{"machine":"build","since":0}\n'],
];

// invariant: a file there that is not one whole choice never reads as no choice: the terminal that chose a machine is
// the one whose next command would change This Mac instead.
describe('broken', () => {
    test.each(shapes)('a choice %s stops a command that destroys', async (_shape, bytes) => {
        // Given - a terminal whose choice is not whole
        const { choices } = keeping(bytes);

        // When - it erases, and asks which machine it uses
        const erased = await typed(choices, 'plugins', 'remove', 'tool', '--yes');
        const bare = await typed(choices, 'use');

        // Then - both are refused, the file and the way out named, and the engine is asked nothing
        expect([erased.exit, erased.asked, bare.exit, bare.asked]).toStrictEqual([1, '', 1, '']);
        expect(erased.said).toContain(place);
        expect(erased.said).toContain('use -');
        expect(erased.said).toContain('use "This Mac"');
        expect(bare.said).toBe(erased.said);
    });

    test.each(shapes)('a choice %s is replaced by the machine named', async (_shape, bytes) => {
        // Given - the ways out of a choice that is not whole, Spwn closed for the last
        const ran = [];
        for (const word of ['-', 'This Mac', 'lab']) {
            const { choices, file } = keeping(bytes);
            const { run } = await choosing(refusing(closed), choices, 't1', pipe);
            const exit = await run.do(background(), ['use', word]);

            // When - the terminal lists after it
            const { asked } = await typed(choices, 'plugins', 'list');
            ran.push([exit, asked, existsSync(file) && readFileSync(file, 'utf8').includes('lab')]);
        }

        // Then - it runs on This Mac, with nothing kept, or on the machine named
        expect(ran).toStrictEqual([
            [0, 'plugins list', false],
            [0, 'plugins list', false],
            [0, 'plugins list --on lab', true],
        ]);
    });

    test('a choice of no machine is a choice of This Mac', async () => {
        // Given - terminals whose choice names none
        const asked = [];
        for (const kept of ['{}', '{"machine":""}', '{"before":"build","since":""}']) {
            const { choices } = keeping(kept);
            const ran = await typed(choices, 'plugins', 'list');
            asked.push(ran.asked);
        }

        // Then - each runs on This Mac
        expect(asked).toStrictEqual(['plugins list', 'plugins list', 'plugins list']);
    });

    test('a file of renames that is not whole renames nothing', async () => {
        // Given - a terminal that chose a machine, and renames cut short
        const { choices, file } = keeping('{"machine":"build"}\n');
        writeFileSync(join(file, '..', 'renamed.json'), '{"build":"for', { mode: 0o600 });

        // When - it lists
        const { asked, exit } = await typed(choices, 'plugins', 'list');

        // Then - it runs on the machine by the name it chose
        expect([exit, asked]).toStrictEqual([0, 'plugins list --on build']);
    });
});
