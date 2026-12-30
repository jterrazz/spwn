import { completionOf, noShell } from '@spwn/core/engine/engine/contract/completion';
import { editOf, homeless } from '@spwn/core/engine/engine/contract/preferences';
import { bind } from '@spwn/core/kernel/call/call';
import { Program } from '@spwn/core/kernel/command/command';
import { background } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';

import { bound } from '../../../application/command/bound.ts';
import { Run } from '../../../application/command/run.ts';
import type { Typed } from '../../../application/gateway/terminal.ts';
import { typed } from '../../../infrastructure/outbound/terminal/commands.ts';
import { Completion } from '../../../infrastructure/outbound/terminal/completion.ts';
import { Header, hour } from '../../../infrastructure/outbound/terminal/header.ts';
import { listed } from '../../../infrastructure/outbound/terminal/listed.ts';
import { pipe } from '../../../infrastructure/outbound/terminal/terminal.ts';
import { cleared, folder, opened, permissions } from '../__setup__/files.ts';
import { drawn, initCall, question, sayings, unnamedMac } from '../__setup__/run.ts';
import { Person } from '../__setup__/seat.adapter.ts';

// value: the commands of a small program, as `completion` is handed them.
const typedCommands: readonly Typed[] = [
    { flags: ['--on', '--json', '--help'], words: 'machines list' },
    { flags: ['--json', '--help'], words: 'machines start' },
    { flags: ['--background', '--json', '--help'], words: 'open' },
];

// value: the lines each shell's script holds among others, for the program above.
const scripted: Readonly<Record<string, readonly string[]>> = {
    bash: [
        "    'machines list'|'machines list '*) offered='--on --json --help' ;;",
        "    'machines') offered='list start' ;;",
        "    '') offered='machines open' ;;",
        'complete -o default -F _spwn_next spwn-next',
    ],
    fish: [
        'complete -c spwn-next -f',
        `complete -c spwn-next -n 'test "$(_spwn_next)" = "machines"' -a 'list start'`,
        String.raw`complete -c spwn-next -n 'string match -q -r -- "^machines list( |\$)" "$(_spwn_next)"' -a '--on --json --help'`,
    ],
    zsh: [
        '#compdef spwn-next',
        `(( \${+functions[compdef]} )) || { autoload -Uz compinit && compinit }`,
        "    'open'|'open '*) offered='--background --json --help' ;;",
        "    'machines') offered='list start' ;;",
        'compdef _spwn_next spwn-next',
    ],
};

async function seated(
    person: Person,
    asked: string[][],
    preferences: string,
    ...args: readonly string[]
): Promise<readonly [exit: number, out: string, err: string]> {
    return await seatedMaking({ asked, person, preferences, prepare: undefined }, ...args);
}

async function seatedMaking(
    seat: {
        readonly about?: string;
        readonly asked: string[][];
        readonly person: Person;
        readonly preferences: string;
        readonly unset?: string;
        readonly prepare: ((context: Context) => Promise<void>) | undefined;
    },
    ...args: readonly string[]
): Promise<readonly [exit: number, out: string, err: string]> {
    const { about, asked, person, preferences, prepare, unset = '' } = seat;
    const said = sayings();
    const { data, drawn: out, errors, out: written } = drawn(said, pipe);
    const { scripts } = listed();
    const run = new Run({
        data,
        drawn: out,
        editor: async () =>
            await Promise.resolve({ editor: 'nano -w', ...(unset === '' ? {} : { unset }) }),
        engine: unnamedMac(asked, about),
        header: new Header({ err: errors, hour, reader: pipe, said }),
        now: () => new Date(0),
        inputs: (name) =>
            name === initCall
                ? [
                      {
                          argument: false,
                          help: 'the name of this Mac, as other devices will see it',
                          many: false,
                          name: 'name',
                          on: false,
                          optional: false,
                          rest: false,
                          short: '',
                          switch: false,
                      },
                  ]
                : [],
        name: 'spwn-next',
        named: (words) => [initCall, words[0] === 'init'],
        needsTerminal: said['needs-terminal'],
        notOpen: said['not-open'],
        preferences,
        ...(prepare === undefined ? {} : { prepare }),
        questions: [question],
        seat: person,
        shells: new Completion({ commands: typedCommands, program: 'spwn-next', scripts }),
    });
    const exit = await run.do(background(), args);
    return [exit, written.said, errors.said];
}

afterEach(cleared);

const nothing = async () => await Promise.resolve({});

describe('terminal', () => {
    // invariant: `preferences edit` with the folder of the file missing makes that folder, and only it, closed to
    // others (mode 0700), through the door of the home before the editor is opened, and never the file: none is there
    // unless the editor wrote one; a folder already there is kept as it is.
    test('testPreferencesEditMakesOnlyItsFolderClosedToOthers', async () => {
        // Given - a home with no folder of preferences, made through the door of the home
        const home = folder();
        const files = await opened(home);
        const preferences = join(home, '.config', 'spwn-next');
        const file = join(preferences, 'preferences.yaml');
        const prepare = async (context: Context): Promise<void> => {
            await files.private(context, '.config/spwn-next');
        };
        const person = new Person({ here: true });

        // When - the preferences are edited twice
        const edits = [];
        for (let times = 0; times < 2; times += 1) {
            const [exit, , err] = await seatedMaking(
                { asked: [], person, preferences: file, prepare },
                'preferences',
                'edit',
            );
            edits.push([
                exit,
                err,
                statSync(preferences).isDirectory(),
                permissions(preferences),
                existsSync(file),
            ]);
        }

        // Then - the folder is made closed to others, no file is, and the editor was opened each time
        expect(edits).toStrictEqual([
            [0, '', true, 0o700, false],
            [0, '', true, 0o700, false],
        ]);
        expect(person.ran).toHaveLength(2);
    });

    // invariant: an editor the person never chose is said on the stream of errors before it opens, with where to choose.
    test('an editor nobody chose is said with the file that names another', async () => {
        // Given - a person whose preferences and configuration name no editor
        const person = new Person({ here: true });
        const unset = '/home/p.yaml';

        // When - they edit their preferences
        const [exit, out, err] = await seatedMaking(
            { asked: [], person, preferences: '/home/p.yaml', prepare: undefined, unset },
            'preferences',
            'edit',
        );

        // Then - the editor is named with the file, and it opened
        expect([exit, out, person.ran]).toStrictEqual([0, '', ['nano -w /home/p.yaml']]);
        expect(err).toBe(
            'opening /home/p.yaml in nano -w; to use another editor, write its name or its path in that file as `editor`\n',
        );
    });

    // invariant: `completion` prints the script of the shell named on the standard output alone, asks no engine and
    // writes no file: each shell offers the next words of the commands typed so far and, once they name a command,
    // its flags; zsh loads its completion first when the shell has not. A shell with no script is refused by its
    // sentence, exit 2.
    test('testCompletionPrintsTheScriptOfItsShellAndAsksNoEngine', async () => {
        // Given - a program of three commands, and an engine that keeps what it is asked
        const asked: string[][] = [];
        const ended: (readonly [string, number, string])[] = [];
        const absent: string[] = [];
        for (const [shell, lines] of Object.entries(scripted)) {
            const [exit, out, err] = await seated(new Person({}), asked, '', 'completion', shell);
            ended.push([shell, exit, err]);
            absent.push(
                ...lines
                    .filter((line) => !out.split('\n').includes(line))
                    .map((line) => `${shell}: ${line}`),
            );
        }
        const [refusedExit, , refusedErr] = await seated(
            new Person({}),
            asked,
            '',
            'completion',
            'tcsh',
        );
        const [, data] = await seated(new Person({}), asked, '', 'completion', 'tcsh', '--json');

        // Then - each shell has its script, tcsh is refused by its sentence, and no engine was asked
        expect(ended).toStrictEqual([
            ['bash', 0, ''],
            ['fish', 0, ''],
            ['zsh', 0, ''],
        ]);
        expect(absent).toStrictEqual([]);
        expect([refusedExit, refusedErr]).toStrictEqual([
            2,
            `${noShell.when}: tcsh\n  repair: ${noShell.repair}\n`,
        ]);
        expect(data).toContain('"code":"engine.no-shell"');
        expect(asked).toStrictEqual([]);
    });

    // invariant: what a shell completes is the calls the program answers but the hidden ones, by the words they are typed
    // by, with the flags they read, then `--json` and `--help`.
    test('testTheCommandsTypedAreTheCallsBoundButTheHidden', () => {
        // Given - a program of two calls the command line binds, then the same with one of them hidden
        const calls = [bind(completionOf, nothing), bind(editOf, nothing)];
        const shown = typed(new Program({ calls, name: 'spwn-next' }));
        const hidden = typed(
            new Program({ calls, hidden: new Set([editOf.name]), name: 'spwn-next' }),
        );

        // Then - each shown is typed with its flags, sorted by its words
        const completed = { flags: ['--json', '--help'], words: 'completion' };
        expect(shown).toStrictEqual([
            completed,
            { flags: ['--json', '--help'], words: 'preferences edit' },
        ]);
        expect(hidden).toStrictEqual([completed]);
    });

    // invariant: `preferences edit` opens the owner's file in his editor only with a person at this terminal, and asks
    // no engine; with none it is refused by the sentence of `needs-terminal`, exit 2, and opens nothing; its help needs
    // no person. An editor that ended in a failure ends the command in one, exit 1.
    test('testPreferencesEditOpensHisFileOnlyAtATerminal', async () => {
        // Given - the owner's preferences file, and persons whose editor ends well or not, or no person
        const asked: string[][] = [];
        const file = '/home/ada/.config/spwn-next/preferences.yaml';
        const said = sayings();
        const edited: (readonly [number, readonly string[], string])[] = [];
        for (const [exits, here] of [
            [0, true],
            [1, true],
            [0, false],
        ] as const) {
            const person = new Person({ exits, here });
            const [exit, , err] = await seated(person, asked, file, 'preferences', 'edit');
            edited.push([exit, person.ran, err]);
        }
        const [helped, help] = await seated(
            new Person({}),
            asked,
            file,
            'preferences',
            'edit',
            '--help',
        );
        const homed = new Person({ here: true });
        const [homelessExit, , homelessErr] = await seated(homed, asked, '', 'preferences', 'edit');
        const [, data] = await seated(
            new Person({ here: true }),
            asked,
            '',
            'preferences',
            'edit',
            '--json',
        );

        // Then - the editor runs only for a person, its failure is the command's, and a home with no file is refused
        expect(edited).toStrictEqual([
            [0, [`nano -w ${file}`], ''],
            [1, [`nano -w ${file}`], ''],
            [2, [], `${said['needs-terminal']?.says ?? ''}\n`],
        ]);
        expect([helped, help.includes(editOf.summary)]).toStrictEqual([0, true]);
        expect([homelessExit, homelessErr, homed.ran]).toStrictEqual([
            2,
            `${homeless.when}\n  repair: ${homeless.repair}\n`,
            [],
        ]);
        expect(data).toContain(`"code":"${homeless.code}"`);
        expect(asked).toStrictEqual([]);
    });

    // invariant: `init` with no name on a Mac that has none asks the person at this terminal the name, once, by the
    // help of its input, and is asked again with it; with no person here, or nothing typed, the refusal stands, naming
    // `--name`, and nothing is asked again.
    test('testInitAsksTheNameOnlyAtATerminal', async () => {
        // Given - a Mac with no name, and a person who types a name, one who types nothing, or no person
        const ended: (readonly [number, string, readonly string[], number, boolean])[] = [];
        for (const [answer, here] of [
            ['macbook', true],
            ['', true],
            ['', false],
        ] as const) {
            const asked: string[][] = [];
            const person = new Person({ answer, here });
            const [exit, out, err] = await seated(person, asked, '', 'init');
            ended.push([
                exit,
                out,
                person.asked,
                asked.length,
                err.includes('give it one with --name'),
            ]);
        }

        // Then - the name typed is asked again, and otherwise the refusal stands, naming --name
        const named = ['name: the name of this Mac, as other devices will see it'];
        expect(ended).toStrictEqual([
            [0, 'init --name macbook\n', named, 2, false],
            [2, '', named, 1, true],
            [2, '', [], 1, true],
        ]);
    });

    test('a question tells the person what the refusal is about before it asks', async () => {
        // Given - a refusal that says what would go, and a person who types nothing
        const person = new Person({ answer: '', here: true });
        const about = 'the guest macos is deleted with its disk of 50 GB';

        // When - the call is asked
        const [exit] = await seatedMaking(
            { about, asked: [], person, preferences: '', prepare: undefined },
            'init',
        );

        // Then - the question said it, and with nothing typed the refusal stands
        expect([exit, person.asked]).toStrictEqual([
            2,
            [`${about}, name: the name of this Mac, as other devices will see it`],
        ]);
    });

    // invariant: the four calls the command line binds are declared by the engine's contract and bound by no engine;
    // the program declares them through the list the command line gives of them.
    test('the calls only the command line binds are the four the engine declares and never binds', () => {
        // Given - the list the command line gives of the calls it binds alone
        const names = [...bound];

        // Then - it names the four, completion and edit among them as their contracts name them
        expect([
            names,
            names.includes(completionOf.name),
            names.includes(editOf.name),
        ]).toStrictEqual([
            ['engine.completion', 'engine.open', 'engine.use', 'preferences.edit'],
            true,
            true,
        ]);
    });

    test('puts the name supplied at the terminal before the option separator', async () => {
        // Given - an unnamed Mac and an explicit end of the command options
        const person = new Person({ answer: 'macbook', here: true });
        const result = await seated(person, [], '', 'init', '--');

        // Then - the engine sees the name as an option of init
        expect(result).toStrictEqual([0, 'init --name macbook --\n', '']);
    });
});
