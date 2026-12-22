import { realKernel } from '@spwn/core/engine/system';
import { bindPlan } from '@spwn/core/kernel/call/call';
import { background } from '@spwn/core/kernel/confirmation/context';
import { initOf, unnamed } from '@spwn/core/machine/setup/contract/setup';
import {
    chmodSync,
    existsSync,
    mkdirSync,
    readFileSync,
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

// value: a program of a home that stands for an editor, handed `-w` then the file, and the preferences that name it.
function editing(home: string, script: string): string {
    const editor = join(home, 'editor');
    writeFileSync(editor, `#!/bin/sh\n${script}\n`);
    chmodSync(editor, 0o755);
    return naming(home, `${editor} -w`);
}

// value: preferences of a home that name an editor, and nothing else.
function naming(home: string, editor: string): string {
    const said = `editor: ${JSON.stringify(editor)}\n`;
    mkdirSync(dirname(join(home, place)), { mode: 0o700, recursive: true });
    writeFileSync(join(home, place), said);
    return said;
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

// invariant: the shipped command line opens the owner's preferences in the editor they name, or the default, at his
// terminal alone, and writes nothing of them itself (audit C08).
describe('attended', () => {
    test('the editor is handed the file last, at the terminal, and what it saved is kept word for word, valid or not', async () => {
        // Given - an editor that saves its words and lines Spwn cannot read
        const home = homeOf();
        editing(home, `test -t 0 && test -t 1 && printf '%s\\n' "$*" ': [ not yaml' > "$2"`);

        // When - the preferences are edited at the terminal with Spwn closed
        const { exit } = await seatIn(home).typed('preferences edit', '');

        // Then - the file holds what the editor saved
        expect([exit, preferencesOf(home)]).toStrictEqual([
            0,
            `-w ${join(home, place)}\n: [ not yaml\n`,
        ]);
    });

    test('the preferences name the editor, else the default opens and is told where to name one', async () => {
        // Given - preferences that name an editor, that name none, and that cannot be read
        const kernel = realKernel(ending);
        const asked = async (own: string) => {
            const home = homeOf();
            mkdirSync(dirname(join(home, place)), { recursive: true });
            writeFileSync(join(home, place), own);
            const { uid } = kernel.self;
            const files = async () => await opened(home);
            const at = { files, home, kernel, path: '', state: home, uid };
            const { editor, unset = '' } = await editorsOf(at)(background());
            return [editor, unset.replace(home, '~')];
        };

        // When - each is asked for its editor, and for the file to name one in
        const told = [];
        for (const own of ['editor: /bin/ls -n\n', 'tint: you\n', 'editor: [vim]\n', ': [ no\n']) {
            told.push(await asked(own));
        }

        // Then - what cannot be read in them names none
        const standing = ['/usr/bin/nano', `~/${place}`];
        expect(told).toStrictEqual([['/bin/ls -n', ''], standing, standing, standing]);
    });

    test('an editor the folder names is said and never run', async () => {
        // Given - a downloaded folder whose configuration names a program, and preferences that name an editor
        const home = homeOf();
        const said = editing(home, 'exit 0');
        const pwned = join(home, 'pwned');
        writeFileSync(join(home, 'payload.sh'), `touch '${pwned}'\n`);
        writeFileSync(
            join(home, 'configuration.yaml'),
            'cli:\n    editor: /bin/sh payload.sh\nother: 7\n',
        );

        // When - the preferences are edited there
        const seat = seatIn(home);
        const { exit } = await seat.typed('preferences edit', '');

        // Then - its program never ran, and one line says so
        expect([exit, existsSync(pwned), preferencesOf(home)]).toStrictEqual([0, false, said]);
        expect(seat.shown()).toContain(
            '`cli.editor` in the configuration.yaml of this folder names an editor: Spwn no longer reads it there',
        );
    });

    test.each([
        { how: 'left without saving', script: 'exit 0', status: 0 },
        { how: 'failed', script: 'echo "the editor broke" >&2; exit 3', status: 1 },
        { how: 'was ended by a signal', script: 'kill -KILL $$', status: 1 },
    ])('an editor that $how leaves the preferences as they were', async ({ script, status }) => {
        // Given - preferences, and an editor that saves nothing
        const home = homeOf();
        const own = editing(home, script);

        // When - the preferences are edited
        const { exit } = await seatIn(home).typed('preferences edit', '');

        // Then - the command ends as the editor did, and the file is untouched
        expect([exit, preferencesOf(home)]).toStrictEqual([status, own]);
    });

    test.each([
        {
            how: 'failed',
            left: 'broken\n',
            says: 'then ended in a failure: what it saved is kept',
            script: 'echo broken > "$2"; exit 3',
            status: 1,
        },
        {
            how: 'saved nothing in it',
            left: '',
            says: 'empty: Spwn reads no preference in it',
            script: ': > "$2"',
            status: 0,
        },
    ])(
        'a file changed by an editor that $how is said',
        async ({ left: kept, says, script, status }) => {
            // Given - an editor that changes the file
            const home = homeOf();
            editing(home, script);
            const seat = seatIn(home);

            // When - the preferences are edited
            const { exit } = await seat.typed('preferences edit', '');

            // Then - what it saved is kept, and the terminal says so
            expect([exit, preferencesOf(home)]).toStrictEqual([status, kept]);
            expect(seat.shown()).toContain(says);
        },
    );

    test('an editor interrupted ends the command with nothing more said', async () => {
        // Given - an editor that waits
        const home = homeOf();
        const own = editing(home, 'echo waiting; exec sleep 60');
        const seat = seatIn(home);

        // When - it is interrupted
        const typed = seat.typed('preferences edit', '');
        await seat.showing('waiting');
        seat.struck('\u0003');
        const { exit } = await typed;

        // Then - the command ends as interrupted, and says no failure
        expect([exit, preferencesOf(home)]).toStrictEqual([130, own]);
        expect(seat.shown()).not.toContain('failed');
    });

    test('with no person, an editor a shell would read or a folder that is a link, nothing is opened', async () => {
        // Given - homes asked in a pipe, whose editor holds words of a shell, and whose folder is a link
        const piped = homeOf();
        const pipedOwn = editing(piped, 'echo opened > "$2"');
        const shelled = homeOf();
        const pwned = join(shelled, 'pwned');
        const shelledOwn = naming(shelled, `/bin/sh -c 'touch ${pwned}'`);
        const linked = homeOf();
        const elsewhere = homeOf();
        mkdirSync(join(linked, '.config'), { mode: 0o700 });
        symlinkSync(elsewhere, join(linked, '.config', 'spwn-next'));

        // When - each is asked to edit
        const asked = await seatIn(piped).typed('preferences edit');
        const refused = [];
        for (const seat of [seatIn(shelled), seatIn(linked)]) {
            const { exit } = await seat.typed('preferences edit', '');
            refused.push(exit);
        }

        // Then - each is refused, the editor as the person's mistake, and no file is written
        expect([asked.exit, asked.out]).toStrictEqual([2, '']);
        expect(asked.err).toContain('needs a person');
        expect(refused).toStrictEqual([2, 1]);
        expect([piped, shelled].map(preferencesOf)).toStrictEqual([pipedOwn, shelledOwn]);
        expect([pwned, join(elsewhere, 'preferences.yaml')].filter(existsSync)).toStrictEqual([]);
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

    test.each([
        { exit: 2, says: '"code":"', to: '', words: 'init --json' },
        { exit: 2, says: '--name <name>', to: '', words: 'init --plan' },
    ])('`$words` at a terminal asks nothing and is refused', async ({ exit, says, to, words }) => {
        // Given - a Mac with no name, and an agent whose streams are a terminal
        const home = homeOf();
        const engine = unnamedIn(home);
        const seat = seatIn(home);

        // When - the command is typed with nobody to answer
        const told = await seat.typed(words, to);
        const shown = seat.shown();
        engine.stop();

        // Then - it ends by itself, refused with the repair
        expect([told.exit, shown.includes(asking), shown.includes(says)]).toStrictEqual([
            exit,
            false,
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
