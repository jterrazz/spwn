import { initOf, unnamed } from '@spwn/core/machine/setup/contract/setup';
import { bindPlan } from '@spwn/core/kernel/call/call';
import {
    chmodSync,
    existsSync,
    mkdirSync,
    readFileSync,
    statSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';

import { answering, homeOf, left, seatIn } from '../__setup__/device.ts';

afterEach(left);

const escape = '\u001B[';
const place = '.config/spwn-next/preferences.yaml';

// value: a program of a home that stands for an editor, and the configuration that names it.
function editing(home: string, script: string): void {
    const editor = join(home, 'editor');
    writeFileSync(editor, `#!/bin/sh\n${script}\n`);
    chmodSync(editor, 0o755);
    writeFileSync(join(home, 'configuration.yaml'), `cli:\n    editor: ${editor} -w\n`);
}

// value: the text of the preferences of a home, none when there is no file.
function preferencesOf(home: string): string | undefined {
    const file = join(home, place);
    return existsSync(file) ? readFileSync(file, 'utf8') : undefined;
}

// invariant: the shipped command line opens the owner's preferences in the editor the configuration names, at his
// terminal alone, and writes nothing of them itself (audit C08).
describe('preferences edit', () => {
    test('the editor is handed the file last, at the terminal, and what it saved is kept word for word, valid or not', async () => {
        // Given - a home with no preferences, and an editor that saves its words and lines Spwn cannot read
        const home = homeOf();
        editing(home, `test -t 0 && test -t 1 && printf '%s\\n' "$*" ': [ not yaml' > "$2"`);

        // When - the preferences are edited at the terminal with Spwn closed
        const { exit } = await seatIn(home).typed('preferences edit', '');

        // Then - the file holds what the editor saved, in a folder closed to others
        expect([exit, preferencesOf(home)]).toStrictEqual([
            0,
            `-w ${join(home, place)}\n: [ not yaml\n`,
        ]);
        expect(statSync(dirname(join(home, place))).mode % 0o1000).toBe(0o700);
    });

    test.each([
        { how: 'left without saving', script: 'exit 0', status: 0 },
        { how: 'failed', script: 'echo "the editor broke" >&2; exit 3', status: 1 },
        { how: 'was ended by a signal', script: 'kill -KILL $$', status: 1 },
    ])('an editor that $how leaves the preferences as they were', async ({ script, status }) => {
        // Given - preferences, and an editor that saves nothing
        const home = homeOf();
        editing(home, script);
        mkdirSync(dirname(join(home, place)), { recursive: true });
        writeFileSync(join(home, place), 'theme: dark\n');

        // When - the preferences are edited
        const { exit } = await seatIn(home).typed('preferences edit', '');

        // Then - the command ends as the editor did, and the file is untouched
        expect([exit, preferencesOf(home)]).toStrictEqual([status, 'theme: dark\n']);
    });

    test('with no person, an editor no path names or a folder that is a link, nothing is opened', async () => {
        // Given - three homes: one asked in a pipe, one whose editor is a bare name, one whose folder is a link
        const piped = homeOf();
        editing(piped, 'echo opened > "$2"');
        const bare = homeOf();
        writeFileSync(join(bare, 'configuration.yaml'), 'cli:\n    editor: nano\n');
        const linked = homeOf();
        editing(linked, 'echo opened > "$2"');
        const elsewhere = homeOf();
        mkdirSync(join(linked, '.config'), { mode: 0o700 });
        symlinkSync(elsewhere, join(linked, '.config', 'spwn-next'));

        // When - each is asked to edit
        const asked = await seatIn(piped).typed('preferences edit');
        const seats = [seatIn(bare), seatIn(linked)];
        const refused = [];
        for (const seat of seats) {
            refused.push((await seat.typed('preferences edit', '')).exit);
        }

        // Then - each is refused, and no file is there
        expect([asked.exit, asked.out, asked.err.includes('needs a person')]).toStrictEqual([
            2,
            '',
            true,
        ]);
        expect(refused).toStrictEqual([1, 1]);
        expect([piped, bare, linked].map(preferencesOf)).toStrictEqual([
            undefined,
            undefined,
            undefined,
        ]);
        expect(existsSync(join(elsewhere, 'preferences.yaml'))).toBe(false);
    });
});

// value: an engine of a home whose Mac has no name, which keeps each name it is asked, none as an empty text.
function unnamedIn(home: string): { readonly names: string[]; readonly stop: () => void } {
    const names: string[] = [];
    const stop = answering(home, [
        bindPlan(
            initOf,
            async (_context, input) => {
                names.push(input.name ?? '');
                return await Promise.reject(unnamed.of(''));
            },
            async () => await Promise.reject(unnamed.of('')),
        ),
    ]);
    return { names, stop };
}

const asking = 'name: ';

describe('init', () => {
    test('a person is asked the name once, and it is asked again of the engine', async () => {
        // Given - a Mac with no name, and a person at a terminal
        const home = homeOf();
        const engine = unnamedIn(home);
        const seat = seatIn(home);

        // When - they type init, then the name asked of them
        const typed = seat.typed('init', '');
        const shown = await seat.showing(asking);
        seat.struck('  macbook \n');
        const { exit } = await typed;
        engine.stop();

        // Then - the engine heard no name, then theirs, and its second refusal stands
        expect(shown.includes('the name other devices see')).toBe(true);
        expect([engine.names, exit]).toStrictEqual([['', 'macbook'], 2]);
    });

    test('an interrupted question ends the command at once, and a pipe is asked nothing and told the repair', async () => {
        // Given - a Mac with no name
        const home = homeOf();
        const engine = unnamedIn(home);
        const seat = seatIn(home);

        // When - the question is interrupted, then init is typed into a pipe
        const typed = seat.typed('init', '');
        await seat.showing(asking);
        seat.struck('\u0003');
        const stopped = await typed;
        const piped = await seat.typed('init');
        engine.stop();

        // Then - the first exits as interrupted, the second says how to give the name, and neither gave one
        expect([stopped.exit, engine.names]).toStrictEqual([130, ['', '']]);
        expect([piped.exit, piped.err.includes('spwn-next init --name <name>')]).toStrictEqual([
            2,
            true,
        ]);
    });
});

describe('what is drawn', () => {
    test('a person reads tones on each stream that is a terminal, and a pipe, a file and --json read none', async () => {
        // Given - a terminal of a home with Spwn closed
        const seat = seatIn(homeOf());

        // When - a report and a refusal are read at the terminal, then each redirected, and as data
        await seat.typed('doctor', '');
        const report = seat.shown();
        await seat.typed('no such', '');
        const refusal = seat.shown();
        const plain = [
            await seat.typed('doctor'),
            await seat.typed('no such'),
            await seat.typed('doctor --json'),
            await seat.typed('no such --json'),
        ];
        const errors = await seat.typed('no such', '> "$O"');

        // Then - only what the terminal showed holds an escape
        expect([report.includes(escape), refusal.includes(escape)]).toStrictEqual([true, true]);
        expect(plain.map(({ err, out }) => `${out}${err}`.includes(escape))).toStrictEqual([
            false,
            false,
            false,
            false,
        ]);
        expect([errors.out.includes(escape), seat.shown().includes(escape)]).toStrictEqual([
            false,
            true,
        ]);
    });
});

// value: the commands the help lists, by their words.
function listed(help: string): readonly string[] {
    return help
        .split('\n')
        .filter((line) => line.startsWith('  '))
        .map((line) => line.slice(2, line.indexOf(':')))
        .toSorted();
}

describe('completion', () => {
    test('each shell completes the commands the help lists, the extensions among them, and no hidden one', async () => {
        // Given - the help of the shipped command line, and the script of each shell
        const seat = seatIn(homeOf());
        const help = listed((await seat.typed('help')).out);
        const scripts = [];
        for (const shell of ['bash', 'zsh', 'fish']) {
            scripts.push((await seat.typed(`completion ${shell}`)).out);
        }

        // When - the commands each script completes the flags of are read
        const [bash = '', zsh = '', fish = ''] = scripts;
        const cased = (script: string): readonly string[] =>
            [...script.matchAll(/^ +'([^']+)'\|'\1 '\*\)/gmu)].map(([, words = '']) => words);
        const matched = [...fish.matchAll(/ -- "\^([^(]+)\(/gu)].map(([, words = '']) => words);

        // Then - each is the help's list
        expect(help.includes('storage free')).toBe(true);
        expect(help.includes('memory dump')).toBe(false);
        expect(
            [cased(bash), cased(zsh), matched].map((offered) => offered.toSorted()),
        ).toStrictEqual([help, help, help]);
    });
});
