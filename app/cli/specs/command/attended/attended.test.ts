import { realKernel } from '@spwn/core/engine/system';
import { bindPlan } from '@spwn/core/kernel/call/call';
import { background } from '@spwn/core/kernel/confirmation/context';
import { initOf, unnamed } from '@spwn/core/machine/setup/contract/setup';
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

import { editorsOf } from '../../../infrastructure/outbound/desktop/editors.ts';
import { answering, homeOf, left, seatIn } from '../__setup__/device.ts';
import { opened } from '../__setup__/files.ts';

afterEach(left);

// value: the end of this process, which no proof here asks of the kernel.
const ending = (code: number): never => {
    throw new Error(`the process was asked to end with ${String(code)}`);
};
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
// value: the commands the help lists, by their words.
function listed(help: string): readonly string[] {
    return help
        .split('\n')
        .filter((line) => line.startsWith('  '))
        .map((line) => line.slice(2, line.indexOf(':')))
        .toSorted();
}

// value: how a script of bash or of zsh writes the case of a command, and the commands a script offers so, sorted.
const cased = /^ +'(?<words>[^']+)'\|'\k<words> '\*\)/gmu;
function offered(script: string, written: RegExp): readonly string[] {
    return [...script.matchAll(written)].map((one) => one.groups?.words ?? '').toSorted();
}

// invariant: the shipped command line opens the owner's preferences in the editor they name, or the configuration, at his
// terminal alone, and writes nothing of them itself (audit C08).
describe('attended', () => {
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
        const folder = dirname(join(home, place));
        expect(statSync(folder).mode % 0o1000).toBe(0o700);
    });

    test('the preferences name the editor first, then the configuration, and the file that opens is where to name one', async () => {
        // Given - a home for each place an editor is named in, or is not
        const kernel = realKernel(ending);
        const asked = async (own: string, configured: string) => {
            const home = homeOf();
            mkdirSync(dirname(join(home, place)), { recursive: true });
            writeFileSync(join(home, place), own);
            writeFileSync(join(home, 'configuration.yaml'), configured);
            const { uid } = kernel.self;
            const files = async () => await opened(home);
            const at = { files, folder: home, home, kernel, path: '', state: home, uid };
            const { editor, unset = '' } = await editorsOf(at)(background());
            return [editor, unset.replace(home, '~')];
        };
        const configured = 'cli:\n    editor: /usr/bin/ed\n';

        // When - each is asked for its editor, and for the file to name one in
        const told = [
            await asked('editor: /bin/ls -n\n', configured),
            await asked('editor: /bin/ls\n', ''),
            await asked('tint: you\n', configured),
            await asked('tint: you\n', ''),
            await asked('editor: [vim]\n', ''),
            await asked(': [ not yaml\n', configured),
        ];

        // Then - the preferences win, what cannot be read in them names none, and only a default has a file to name
        expect(told).toStrictEqual([
            ['/bin/ls -n', ''],
            ['/bin/ls', ''],
            ['/usr/bin/ed', ''],
            ['/usr/bin/nano', `~/${place}`],
            ['/usr/bin/nano', `~/${place}`],
            ['/usr/bin/ed', ''],
        ]);
    });

    test('an editor of the preferences opens them, whatever the environment and the configuration say', async () => {
        // Given - a home whose preferences name an editor, whose configuration names another
        const home = homeOf();
        editing(home, 'printf wrong > "$2"');
        const own = join(home, 'own');
        writeFileSync(own, '#!/bin/sh\necho "tint: you" >> "$1"\n');
        chmodSync(own, 0o755);
        mkdirSync(dirname(join(home, place)), { recursive: true });
        writeFileSync(join(home, place), `editor: ${own}\n`);

        // When - the preferences are edited
        const seat = seatIn(home);
        const { exit } = await seat.typed('preferences edit', '');

        // Then - it is the preferences' own that opened, and nothing is said of another
        expect([exit, preferencesOf(home)]).toStrictEqual([0, `editor: ${own}\ntint: you\n`]);
        expect(seat.shown()).not.toContain('to use another editor');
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
            const { exit } = await seat.typed('preferences edit', '');
            refused.push(exit);
        }

        // Then - each is refused, and no file is there
        expect([asked.exit, asked.out]).toStrictEqual([2, '']);
        expect(asked.err).toContain('needs a person');
        expect(refused).toStrictEqual([1, 1]);
        expect([piped, bare, linked].map(preferencesOf)).toStrictEqual([
            undefined,
            undefined,
            undefined,
        ]);
        expect(existsSync(join(elsewhere, 'preferences.yaml'))).toBe(false);
    });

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
        expect(shown).toContain('the name of this Mac, as other devices will see it');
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

    test.each(['machines ssh dev', 'machines unlock studio'])(
        '`%s` at a terminal with Spwn closed says it is not open, and opens no session',
        async (words) => {
            // Given - a terminal of a home with Spwn closed
            const seat = seatIn(homeOf());

            // When - the session is asked for with every stream at the terminal
            const { exit } = await seat.typed(words, '');

            // Then - it is refused before any ssh, by the sentence of a closed app
            expect(exit).toBe(3);
            await expect(seat.showing('is not open')).resolves.toContain('is not open');
        },
    );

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

    test('each shell completes the commands the help lists, the extensions among them, and no hidden one', async () => {
        // Given - the help of the shipped command line, and the script of each shell
        const seat = seatIn(homeOf());
        const helped = await seat.typed('help');
        const help = listed(helped.out);
        const scripts = [];
        for (const shell of ['bash', 'zsh', 'fish']) {
            const { out } = await seat.typed(`completion ${shell}`);
            scripts.push(out);
        }

        // When - the commands each script completes the flags of are read
        const [bash = '', zsh = '', fish = ''] = scripts;
        const matched = offered(fish, / -- "\^(?<words>[^(]+)\(/gu);

        // Then - each is the help's list
        expect(help).toContain('storage free');
        expect(help).not.toContain('memory dump');
        expect([offered(bash, cased), offered(zsh, cased), matched]).toStrictEqual([
            help,
            help,
            help,
        ]);
    });
});
