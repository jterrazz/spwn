import { background } from '@spwn/core/kernel/confirmation/context';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';

import {
    editorOf,
    handed,
    seated,
    Terminal,
} from '../../../infrastructure/outbound/terminal/seat.ts';

// value: what a run at the terminal was asked: its program, its words and the variables it was handed.
type Asked = {
    readonly args: readonly string[];
    readonly env: readonly string[];
    readonly program: string;
};

// value: a terminal at which this line is typed.
const keysOf = (line: string) => async () =>
    await Promise.resolve({
        dropped: async () => {
            await Promise.resolve();
        },
        line: async () => await Promise.resolve(line),
    });

// value: a seat whose door records each program run at the terminal and answers 0.
function recording(env: readonly string[]): readonly [Terminal, Asked[]] {
    const asked: Asked[] = [];
    const seat = new Terminal({
        door: {
            attend: async (_context, command) => {
                asked.push({
                    args: command.args ?? [],
                    env: command.env ?? [],
                    program: command.program,
                });
                return await Promise.resolve(0);
            },
        },
        env,
        err: { write: () => undefined },
        here: true,
        keys: keysOf(''),
    });
    return [seat, asked];
}

// value: the one file K-01 lets read the environment, run by a program of its own.
const adapter = fileURLToPath(
    new URL(
        '../../../../../core/engine/engine/internal/infrastructure/process/environment.ts',
        import.meta.url,
    ),
);

// value: what K-01's adapter reads at the terminal, in a program started with this environment and no other.
function readIn(
    env: Readonly<Record<string, string>>,
): Readonly<Partial<Record<'LANG' | 'TERM', string>>> {
    const script = `const said = (await import(${JSON.stringify(adapter)})).atTheTerminal();
console.log(said.TERM ?? '');
console.log(said.LANG ?? '');`;
    const run = Bun.spawnSync([process.execPath, '-e', script], { env: { ...env } });
    const [kind = '', language = ''] = run.stdout.toString().split('\n');
    return {
        ...(kind === '' ? {} : { TERM: kind }),
        ...(language === '' ? {} : { LANG: language }),
    };
}

describe('seat', () => {
    // invariant: a person sits at the terminal only when its input, its output and its errors are each a terminal; the
    // oracle also read TERM, NO_COLOR, CI and two variables more, which no file but the adapter may read (K-01).
    test('a person sits at the terminal when its three streams are terminals, and no stream fewer', () => {
        // Given - the answers of isatty for the three streams, each with one stream that is no terminal or unread
        const yes = { value: true };
        const no = { value: false };
        const failed = { error: 'EBADF' };

        // When - each is read as a seat
        const read = [
            seated([yes, yes, yes]),
            seated([no, yes, yes]),
            seated([yes, no, yes]),
            seated([yes, yes, no]),
            seated([yes, failed, yes]),
            seated([yes, yes]),
        ];

        // Then - only the three terminals seat a person
        expect(read).toStrictEqual([true, false, false, false, false, false]);
    });

    test('a question says what it is about before the help of its input', async () => {
        // Given - a person at a terminal that keeps every word written to it
        let written = '';
        const seat = new Terminal({
            door: { attend: async () => await Promise.resolve(0) },
            env: [],
            err: {
                write: (text) => {
                    written += text;
                },
            },
            here: true,
            keys: keysOf('macos'),
        });
        const input = {
            argument: false,
            help: 'type the name of the image',
            many: false,
            name: 'replace',
            on: false,
            optional: false,
            rest: false,
            short: '',
            switch: false,
        };

        // When - the name is asked
        const typed = await seat.ask(background(), input, 'macos: the guest macos is deleted');

        // Then - the person read what goes before typing
        expect([typed, written]).toStrictEqual([
            'macos',
            'macos: the guest macos is deleted\ntype the name of the image\nreplace: ',
        ]);
    });

    // invariant: `ssh` and an editor run at the terminal are handed the home, the kind of the terminal and the language
    // the owner's environment says, and no other of its variables (plan amendment 112, the re-check's findings 5, 6).
    test('a program run at the terminal is handed the home, TERM and LANG alone', async () => {
        // Given - an environment that sets TERM, LANG and PATH, read by K-01's adapter, and a seat composed with it
        const terminal = readIn({
            LANG: 'fr_FR.UTF-8',
            PATH: '/planted/bin',
            TERM: 'xterm-256color',
        });
        const [seat, asked] = recording(handed('/home/owner', terminal));

        // When - a session is run at the terminal
        await seat.session(background(), '/usr/bin/ssh', ['dev']);

        // Then - it is handed the three variables and no PATH; with none set, nothing but the home
        expect(asked.map((one) => one.env)).toStrictEqual([
            ['HOME=/home/owner', 'TERM=xterm-256color', 'LANG=fr_FR.UTF-8'],
        ]);
        expect(handed('/home/owner', readIn({}))).toStrictEqual(['HOME=/home/owner']);
        expect(handed(undefined, {})).toStrictEqual([]);
    });

    // invariant: the editor runs with no shell, its words split at spaces, the file its last word; a name that holds a
    // word a shell reads, or whose program is not named from the root, is refused before anything runs (plan amendment
    // 112, the re-check's finding 8).
    test('the editor runs with no shell, by its path and plain words, and a name a shell would read is refused', async () => {
        // Given - a seat that records what it runs
        const [seat, asked] = recording(['HOME=/home/owner']);

        // When - the editor is run on the file, then names a shell would read, or with no path, are read
        await seat.edit(
            background(),
            '/usr/bin/vim  -n',
            '/home/owner/.config/spwn-next/preferences',
        );
        const refused = [
            'vim',
            '/usr/bin/vim; rm -rf ~',
            '$EDITOR',
            '/usr/bin/vim "$1"',
            'code --wait',
            '',
        ].map((editor) => {
            try {
                editorOf(editor, 'f');
                return '';
            } catch (error) {
                const said = error instanceof Error ? error.message : '';
                if (said.includes('holds words a shell reads')) {
                    return 'shell';
                }
                return said.includes('neither a plain name nor a path from the root')
                    ? 'path'
                    : said;
            }
        });

        // Then - vim itself is run with its word and the file, never /bin/sh, and each other name is refused
        expect(asked).toStrictEqual([
            {
                args: ['-n', '/home/owner/.config/spwn-next/preferences'],
                env: ['HOME=/home/owner'],
                program: '/usr/bin/vim',
            },
        ]);
        expect(refused).toStrictEqual(['path', 'shell', 'shell', 'shell', 'path', 'path']);
    });
});
