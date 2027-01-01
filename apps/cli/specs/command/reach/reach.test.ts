import { login } from '@spwn/core';
import { realKernel, terminal } from '@spwn/core/engine/system';
import type { Meta } from '@spwn/core/kernel/call/call';
import { bind } from '@spwn/core/kernel/call/call';
import { background } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { exec, ssh } from '@spwn/core/machine/machine/contract/machines';
import { unpinned } from '@spwn/core/machine/machine/contract/modes';
import { describe, expect, test } from 'vitest';

import { Run } from '../../../application/command/run.ts';
import { closed } from '../../../application/gateway/engine.ts';
import type { Answer, Engine } from '../../../application/gateway/engine.ts';
import { pipe } from '../../../infrastructure/outbound/terminal/terminal.ts';
import { drawn, sayings } from '../__setup__/run.ts';
import { Person } from '../__setup__/seat.adapter.ts';

// value: the declarations of the two calls the command line answers by running ssh, as the engine declares them.
const reaches: readonly Meta[] = [
    bind(ssh, async () => await Promise.resolve({ address: '', config: '', machine: '' })).meta(),
    bind(exec, async () => await Promise.resolve({ address: '', config: '', machine: '' })).meta(),
];

// value: an engine that answers `machines.ssh` and `machines.exec` for `build`, refuses `loose` as unpinned, or is
// closed; every words it was asked. An answer may carry more than its contract, which reaches no argv.
function reaching(
    asked: string[][],
    shut = false,
    more: Readonly<Record<string, string>> = {},
): Engine {
    return {
        ask: async (_context, words, each: (answer: Answer) => void) => {
            asked.push([...words]);
            if (shut) {
                throw closed;
            }
            if (words[2] === 'loose') {
                throw unpinned.of('loose');
            }
            each({
                call: `machines.${words[1] ?? ''}`,
                document: {
                    address: '192.168.64.9',
                    config: '/state/ssh/config',
                    machine: 'build',
                    ...more,
                },
                words: '',
            });
            await Promise.resolve();
        },
    };
}

// value: a person whose sessions run for real, as the terminal of the command line runs them.
class Typing extends Person {
    readonly #terminal = terminal(
        realKernel(() => {
            throw new Error('the command line ended');
        }),
    );

    override async session(context: Context, program: string, args: readonly string[]) {
        return await this.#terminal.attend(context, { args, program });
    }
}

async function reachedRun(
    person: Person | undefined,
    engine: Engine,
    ...args: readonly string[]
): Promise<readonly [exit: number, out: string, err: string]> {
    return await reachedBy(login, person, engine, ...args);
}

async function reachedBy(
    makeLogin: typeof login | undefined,
    person: Person | undefined,
    engine: Engine,
    ...args: readonly string[]
): Promise<readonly [exit: number, out: string, err: string]> {
    const said = sayings();
    const { data, drawn: out, errors, out: written } = drawn(said, pipe);
    const run = new Run({
        data,
        drawn: out,
        engine,
        name: 'spwn-next',
        named: () => ['', false],
        needsTerminal: said['needs-terminal'],
        notOpen: said['not-open'],
        reaches,
        ...(person === undefined ? {} : { seat: person }),
        ...(makeLogin === undefined ? {} : { login: makeLogin }),
    });
    const exit = await run.do(background(), args);
    return [exit, written.said, errors.said];
}

// value: words as one line a POSIX shell reads back into the same words, each in single quotes.
function quoted(words: readonly string[]): string {
    return words.map((word) => `'${word.replaceAll("'", String.raw`'\''`)}'`).join(' ');
}

describe('reach', () => {
    test('a session runs the login command supplied at startup', async () => {
        // Given - a terminal that records the command for the machine the engine found
        const person = new Person({ exits: 3, here: true });
        const [exit] = await reachedBy(
            (got) => ['test-login', got.machine],
            person,
            reaching([]),
            'machines',
            'ssh',
            'build',
        );

        // Then - the supplied command ran and its status reached the caller
        expect([person.ran, exit]).toStrictEqual([['test-login build'], 3]);
    });

    test('a computer with no ssh is told which program to install, as a refusal', async () => {
        // Given - a person whose computer holds no ssh where it is looked for
        const person = new Typing({ here: true });
        const [exit, , err] = await reachedBy(
            () => ['/nowhere/bin/ssh', 'build'],
            person,
            reaching([]),
            'machines',
            'ssh',
            'build',
        );

        // Then - it reads a sentence that names it and the repair
        expect(exit).toBe(2);
        expect(err).toMatch(/: \/nowhere\/bin\/ssh\n {2}repair: install the program/u);
    });

    test('a machine that reaches another hands its login the host key its Mac told it', async () => {
        // Given - an engine that answers a machine, with a pin and no file
        const person = new Person({ exits: 0, here: true });
        const pin = { config: '', hostKey: 'ssh-ed25519 AAAA' };
        await reachedBy(
            (got, words) => ['test-login', got.hostKey ?? 'none', ...(words ?? [])],
            person,
            reaching([], false, pin),
            'machines',
            'exec',
            'build',
            '--',
            'true',
        );

        // Then - its login holds the pin
        expect(person.ran).toStrictEqual(['test-login ssh-ed25519 AAAA|true']);
    });

    // invariant: `machines ssh` and `machines exec` run the owner's ssh on Spwn's own configuration alone, `-t` for a
    // session and `-T` for a command, `--` before the machine, and exit with what ssh exited with; a command reaches
    // the machine as its words, each quoted whole, so none is read as two nor as a command of this Mac.
    test('testMachinesSSHAndExecExitWithWhatSshExitedWith', async () => {
        // Given - an engine that answers for `build`, and a person whose ssh exits 7
        const words = ['sh', '-c', 'exit 7', 'a b', '$(id)', "it's", ''];
        const ran: (readonly [
            readonly [number, string, string],
            readonly string[],
            readonly string[][],
        ])[] = [];
        for (const [args, here] of [
            [['machines', 'ssh', 'build'], true],
            [['machines', 'exec', 'build', '--', ...words], false],
        ] as const) {
            const asked: string[][] = [];
            const person = new Person({ exits: 7, here });
            ran.push([await reachedRun(person, reaching(asked), ...args), person.ran, asked]);
        }

        // Then - the command ends with the words typed, each quoted whole
        expect(ran[1]?.[1][0]?.endsWith(` ${quoted(words)}`)).toBe(true);

        // Then - each ran ssh once, `--` before the machine, exited 7, and the engine was asked the words typed
        expect(ran).toStrictEqual([
            [
                [7, '', ''],
                ['/usr/bin/ssh -F|/state/ssh/config|-t|--|build'],
                [['machines', 'ssh', 'build']],
            ],
            [
                [7, '', ''],
                [
                    expect.stringMatching(
                        /^\/usr\/bin\/ssh -F\|\/state\/ssh\/config\|-T\|--\|build\|'\/bin\/sh' '-c' /u,
                    ),
                ],
                [['machines', 'exec', 'build', '--', ...words]],
            ],
        ]);
    });

    // invariant: a refusal is said before ssh runs: `machines ssh` with no person at the terminal is refused before
    // the engine is asked, exit 2; Spwn closed is exit 3; a refusal of the engine is its own, and nothing runs.
    test('testMachinesSSHAndExecSayARefusalBeforeSshRuns', async () => {
        // Given - no person at the terminal, an engine that is closed, or one that refuses `loose` as unpinned
        const ended: (readonly [number, string, number, readonly string[], boolean])[] = [];
        for (const [args, here, shut, says] of [
            [['machines', 'ssh', 'build'], false, false, 'needs a person'],
            [['machines', 'ssh', 'build'], true, true, 'Spwn Next is not open'],
            [['machines', 'exec', 'build', '--', 'true'], false, true, 'Spwn Next is not open'],
            [['machines', 'exec', 'loose', '--', 'true'], false, false, 'loose'],
        ] as const) {
            const asked: string[][] = [];
            const person = new Person({ here });
            const [exit, out, err] = await reachedRun(person, reaching(asked, shut), ...args);
            ended.push([exit, out, asked.length, person.ran, err.includes(says)]);
        }

        // Then - each is refused by its own sentence and status, and ssh never ran
        expect(ended).toStrictEqual([
            [2, '', 0, [], true],
            [3, '', 1, [], true],
            [3, '', 1, [], true],
            [2, '', 1, [], true],
        ]);
    });

    // invariant: a command line composed with no seat runs no session: `machines ssh` and `exec` are
    // refused by the sentence of `needs-terminal` before the engine is asked, exit 2, and never end in 0 having run
    // nothing; their help needs no seat.
    test('a reach with no seat composed is refused before anything runs', async () => {
        // Given - a command line with no seat, over an engine that answers for `build`
        const ended: (readonly [number, string, number, boolean])[] = [];
        for (const args of [
            ['machines', 'ssh', 'build'],
            ['machines', 'exec', 'build', '--', 'true'],
            ['machines', 'exec', 'build', '--', 'tool', '--help'],
            ['machines', 'exec', '--help'],
        ]) {
            const asked: string[][] = [];
            const [exit, out, err] = await reachedRun(undefined, reaching(asked), ...args);
            ended.push([
                exit,
                out === '' ? '' : 'helped',
                asked.length,
                err.includes('needs a person'),
            ]);
        }

        // Then - both are refused as needing a person, the engine never asked; the help is said
        expect(ended).toStrictEqual([
            [2, '', 0, true],
            [2, '', 0, true],
            [2, '', 0, true],
            [0, 'helped', 0, false],
        ]);
    });

    // invariant: a command line composed with no ssh to run carries no session either: `machines ssh` and
    // `exec` are refused by the sentence of `needs-terminal` before the engine is asked, a person at the terminal or
    // not, and never fall through to the engine; their help needs no ssh.
    test('a reach with no ssh composed is refused before the engine is asked', async () => {
        // Given - a command line with a person at its seat and no ssh, over an engine that answers for `build`
        const ended: (readonly [number, string, number, readonly string[], boolean])[] = [];
        for (const args of [
            ['machines', 'ssh', 'build'],
            ['machines', 'exec', 'build', '--', 'true'],
            ['machines', 'ssh', '--help'],
        ]) {
            const asked: string[][] = [];
            const person = new Person({ here: true });
            const [exit, out, err] = await reachedBy(undefined, person, reaching(asked), ...args);
            ended.push([
                exit,
                out === '' ? '' : 'helped',
                asked.length,
                person.ran,
                err.includes('needs a person'),
            ]);
        }

        // Then - both are refused as needing a person, the engine never asked, ssh never run; the help is said
        expect(ended).toStrictEqual([
            [2, '', 0, [], true],
            [2, '', 0, [], true],
            [0, 'helped', 0, [], false],
        ]);
    });

    // invariant: a machine name never becomes a flag of ssh: a machine spelled as an option is refused before ssh
    // runs, and an option among the words of `exec` reaches the machine quoted, after `--`, never this Mac's ssh.
    test('a machine named as an option is refused, and an option of exec reaches the machine as a word', async () => {
        // Given - an engine that answers a machine spelled as an option of ssh
        const asked: string[][] = [];
        const named = new Person({ here: true });
        const answered: Engine = {
            ask: async (_context, words, each) => {
                asked.push([...words]);
                each({
                    call: 'machines.ssh',
                    document: {
                        address: '192.168.64.9',
                        config: '/state/ssh/config',
                        machine: '-oProxyCommand=x',
                    },
                    words: '',
                });
                await Promise.resolve();
            },
        };
        const [exit, , err] = await reachedRun(named, answered, 'machines', 'ssh', 'build');
        const person = new Person({});
        await reachedRun(
            person,
            reaching([]),
            'machines',
            'exec',
            'build',
            '--',
            '-oProxyCommand=x',
        );

        // Then - the machine is refused by its name and ssh never ran; the word of exec reached ssh quoted, after `--`
        expect([exit, named.ran]).toStrictEqual([2, []]);
        expect(err).toContain('-oProxyCommand=x');
        expect(person.ran).toStrictEqual([
            expect.stringMatching(
                /^\/usr\/bin\/ssh -F\|\/state\/ssh\/config\|-T\|--\|build\|'\/bin\/sh' '-c' .* '-oProxyCommand=x'$/u,
            ),
        ]);
    });

    // invariant: what the engine answers beyond the machine, its address and the configuration reaches no word ssh is
    // handed, so no secret a document carries is put where every process of the computer reads it.
    test('ssh is handed no word of an answer but the machine and its configuration', async () => {
        // Given - an engine whose every answer carries a token beside its contract
        const secret = ['g', 'hp_', 'Q9w8E7r6T5'.repeat(4)].join('');
        const ran: (readonly string[])[] = [];
        for (const args of [
            ['machines', 'ssh', 'build'],
            ['machines', 'exec', 'build', '--', 'true'],
        ]) {
            const person = new Person({ here: true });
            await reachedRun(person, reaching([], false, { token: secret }), ...args);
            ran.push(person.ran);
        }

        // Then - ssh ran once for each, and no word it was handed holds the token
        expect(ran.map((one) => one.length)).toStrictEqual([1, 1]);
        expect(ran.flat().filter((one) => one.includes(secret))).toStrictEqual([]);
    });
});
