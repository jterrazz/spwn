import { completionOf, noShell } from '@spwn/core/engine/engine/contract/completion';
import { editOf, homeless } from '@spwn/core/engine/engine/contract/preferences';
import { Program } from '@spwn/core/kernel/command/command';
import { background } from '@spwn/core/kernel/confirmation/context';

import { Run } from '../../application/command/run.ts';
import type { Typed } from '../../application/gateway/terminal.ts';
import { typed } from '../../infrastructure/outbound/terminal/commands.ts';
import { Completion } from '../../infrastructure/outbound/terminal/completion.ts';
import { listed } from '../../infrastructure/outbound/terminal/listed.ts';
import { pipe } from '../../infrastructure/outbound/terminal/terminal.ts';
import { drawn, initCall, Person, question, sayings, unnamedMac } from '../__setup__/run.ts';

// value: the commands of a small program, as `completion` is handed them.
const typedCommands: readonly Typed[] = [
    { flags: ['--on', '--json', '--help'], words: 'machines list' },
    { flags: ['--json', '--help'], words: 'machines start' },
    { flags: ['--background', '--json', '--help'], words: 'open' },
];

async function seated(
    person: Person,
    asked: string[][],
    preferences: string,
    ...args: readonly string[]
): Promise<readonly [exit: number, out: string, err: string]> {
    const said = await sayings();
    const { data, drawn: out, errors, out: written } = drawn(said, pipe);
    const run = new Run({
        data,
        drawn: out,
        editor: 'nano -w',
        engine: unnamedMac(asked),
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
        questions: [question],
        seat: person,
        shells: new Completion({
            commands: typedCommands,
            program: 'spwn-next',
            scripts: (await listed()).scripts,
        }),
    });
    const exit = await run.do(background(), args);
    return [exit, written.said, errors.said];
}

describe('terminal', () => {
    // invariant: `completion` prints the script of the shell named on the standard output alone, asks no engine and
    // writes no file: each shell offers the next words of the commands typed so far and, once they name a command,
    // its flags; zsh loads its completion first when the shell has not. A shell with no script is refused by its
    // sentence, exit 2.
    test('testCompletionPrintsTheScriptOfItsShellAndAsksNoEngine', async () => {
        const asked: string[][] = [];
        const shells: Readonly<Record<string, readonly string[]>> = {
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
                '(( ${+functions[compdef]} )) || { autoload -Uz compinit && compinit }',
                "    'open'|'open '*) offered='--background --json --help' ;;",
                "    'machines') offered='list start' ;;",
                'compdef _spwn_next spwn-next',
            ],
        };
        for (const [shell, lines] of Object.entries(shells)) {
            const [exit, out, err] = await seated(new Person({}), asked, '', 'completion', shell);
            expect([shell, exit, err]).toEqual([shell, 0, '']);
            for (const line of lines) {
                expect(out.split('\n')).toContain(line);
            }
        }
        const [exit, , err] = await seated(new Person({}), asked, '', 'completion', 'tcsh');
        expect(exit).toBe(2);
        expect(err).toBe(`${noShell.when}: tcsh\n  repair: ${noShell.repair}\n`);
        const [, data] = await seated(new Person({}), asked, '', 'completion', 'tcsh', '--json');
        expect(data).toContain('"code":"engine.no-shell"');
        expect(asked).toEqual([]);
    });

    // invariant: what a shell completes is every command but the hidden ones, and the options `commands.yaml` gives a
    // command no call answers, then `--json` and `--help`.
    test('testTheCommandsTypedAreTheDeclaredOnesButTheHidden', () => {
        const declared = Bun.YAML.parse(`commands:
    - { name: open, group: spwn, inputs: [{ name: background, as: switch }] }
    - { name: completion, group: spwn, inputs: [{ name: shell, as: argument }] }
    - { name: internal engine, group: internal }
`);
        expect(typed(declared, new Program({ calls: [], name: 'spwn-next' }), [])).toEqual([
            { flags: ['--json', '--help'], words: 'completion' },
            { flags: ['--background', '--json', '--help'], words: 'open' },
        ]);
    });

    // invariant: `preferences edit` opens the owner's file in his editor only with a person at this terminal, and asks
    // no engine; with none it is refused by the sentence of `needs-terminal`, exit 2, and opens nothing; its help needs
    // no person. An editor that ended in a failure ends the command in one, exit 1.
    test('testPreferencesEditOpensHisFileOnlyAtATerminal', async () => {
        const asked: string[][] = [];
        const file = '/home/ada/.config/spwn-next/preferences.yaml';
        const said = await sayings();
        for (const each of [
            { err: '', exit: 0, exits: 0, here: true, opened: [`nano -w ${file}`] },
            { err: '', exit: 1, exits: 1, here: true, opened: [`nano -w ${file}`] },
            { err: `${said['needs-terminal']?.says ?? ''}\n`, exit: 2, exits: 0, here: false, opened: [] },
        ]) {
            const person = new Person({ exits: each.exits, here: each.here });
            const [exit, , err] = await seated(person, asked, file, 'preferences', 'edit');
            expect([exit, person.ran, err]).toEqual([each.exit, each.opened, each.err]);
        }
        const [helped, out] = await seated(new Person({}), asked, file, 'preferences', 'edit', '--help');
        expect(helped).toBe(0);
        expect(out).toContain(editOf.summary);
        const homeless1 = new Person({ here: true });
        const [exit, , err] = await seated(homeless1, asked, '', 'preferences', 'edit');
        expect([exit, err, homeless1.ran]).toEqual([2, `${homeless.when}\n  repair: ${homeless.repair}\n`, []]);
        const [, data] = await seated(new Person({ here: true }), asked, '', 'preferences', 'edit', '--json');
        expect(data).toContain(`"code":"${homeless.code}"`);
        expect(asked).toEqual([]);
    });

    // invariant: `init` with no name on a Mac that has none asks the person at this terminal the name, once, by the
    // help of its input, and is asked again with it; with no person here, or nothing typed, the refusal stands, naming
    // `--name`, and nothing is asked again.
    test('testInitAsksTheNameOnlyAtATerminal', async () => {
        for (const each of [
            { answer: 'macbook', asks: 1, calls: 2, exit: 0, here: true, out: 'init --name macbook\n' },
            { answer: '', asks: 1, calls: 1, exit: 2, here: true, out: '' },
            { answer: '', asks: 0, calls: 1, exit: 2, here: false, out: '' },
        ]) {
            const asked: string[][] = [];
            const person = new Person({ answer: each.answer, here: each.here });
            const [exit, out, err] = await seated(person, asked, '', 'init');
            expect([exit, out, person.asked.length, asked.length]).toEqual([
                each.exit,
                each.out,
                each.asks,
                each.calls,
            ]);
            if (each.exit !== 0) {
                expect(err).toContain('give it one with --name');
            }
            if (each.asks === 1) {
                expect(person.asked[0]).toBe('name: the name of this Mac, as other devices will see it');
            }
        }
    });

    // invariant: the four calls the command line binds are declared by the engine's contract and bound by no engine:
    // `completion` is read by its argument, as every command is.
    test('the four calls only the command line binds are declared once, under their names', () => {
        expect(completionOf.name).toBe('engine.completion');
        expect(editOf.name).toBe('preferences.edit');
    });
});
