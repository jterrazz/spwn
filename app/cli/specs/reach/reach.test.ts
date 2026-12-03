import { unlock } from '@spwn/core/machine/machine/contract/macs';
import { exec, ssh } from '@spwn/core/machine/machine/contract/machines';
import { unpinned } from '@spwn/core/machine/machine/contract/modes';
import type { Meta } from '@spwn/core/kernel/call/call';
import { bind } from '@spwn/core/kernel/call/call';
import { background } from '@spwn/core/kernel/confirmation/context';

import { Run } from '../../application/command/run.ts';
import { closed } from '../../application/gateway/engine.ts';
import type { Answer, Engine } from '../../application/gateway/engine.ts';
import { pipe } from '../../infrastructure/outbound/terminal/terminal.ts';
import { drawn, Person, sayings } from '../__setup__/run.ts';

// value: the declarations of the three calls the command line answers by running ssh, as the engine declares them.
const reaches: readonly Meta[] = [
    bind(ssh, async () => await Promise.resolve({ address: '', config: '', machine: '' })).meta(),
    bind(exec, async () => await Promise.resolve({ address: '', config: '', machine: '' })).meta(),
    bind(unlock, async () => await Promise.resolve({ address: '', known: '', mac: '' })).meta(),
];

// value: an engine that answers `machines.ssh` and `machines.exec` for `build`, refuses `loose` as unpinned, or is
// closed; every words it was asked. An answer may carry more than its contract, which reaches no argv.
function reaching(asked: string[][], shut = false, more: Readonly<Record<string, string>> = {}): Engine {
    return {
        ask: async (_context, words, each: (answer: Answer) => void) => {
            asked.push([...words]);
            if (shut) {
                throw closed;
            }
            if (words[2] === 'loose') {
                throw unpinned.of('loose');
            }
            if (words[1] === 'unlock') {
                each({
                    call: 'machines.unlock',
                    document: { address: '192.168.1.20', known: '/state/ssh/mini.preboot', mac: 'mini', ...more },
                    words: '',
                });
            } else {
                each({
                    call: `machines.${words[1] ?? ''}`,
                    document: { address: '192.168.64.9', config: '/state/ssh/config', machine: 'build', ...more },
                    words: '',
                });
            }
            await Promise.resolve();
        },
    };
}

async function reachedRun(
    person: Person,
    engine: Engine,
    ...args: readonly string[]
): Promise<readonly [exit: number, out: string, err: string]> {
    const said = await sayings();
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
        seat: person,
        ssh: '/usr/bin/ssh',
    });
    const exit = await run.do(background(), args);
    return [exit, written.said, errors.said];
}

// value: words as one line a POSIX shell reads back into the same words, each in single quotes.
function quoted(words: readonly string[]): string {
    return words.map((word) => `'${word.replaceAll("'", String.raw`'\''`)}'`).join(' ');
}

describe('reach', () => {
    // invariant: `machines ssh` and `machines exec` run the owner's ssh on Spwn's own configuration alone, `-t` for a
    // session and `-T` for a command, `--` before the machine, and exit with what ssh exited with; a command reaches
    // the machine as its words, each quoted whole, so none is read as two nor as a command of this Mac.
    test('testMachinesSSHAndExecExitWithWhatSshExitedWith', async () => {
        const words = ['sh', '-c', 'exit 7', 'a b', '$(id)', "it's", ''];
        for (const [args, here, session] of [
            [['machines', 'ssh', 'build'], true, '/usr/bin/ssh -F|/state/ssh/config|-t|--|build'],
            [
                ['machines', 'exec', 'build', '--', ...words],
                false,
                `/usr/bin/ssh -F|/state/ssh/config|-T|--|build|${quoted(words)}`,
            ],
            [
                ['machines', 'unlock', 'mini'],
                true,
                '/usr/bin/ssh -F|none|-o|PreferredAuthentications=password|-o|PubkeyAuthentication=no|-o|IdentityAgent=none|-o|StrictHostKeyChecking=accept-new|-o|UserKnownHostsFile=/state/ssh/mini.preboot|-o|GlobalKnownHostsFile=none|-o|UpdateHostKeys=no|--|192.168.1.20',
            ],
        ] as const) {
            const asked: string[][] = [];
            const person = new Person({ exits: 7, here });
            expect([args, ...(await reachedRun(person, reaching(asked), ...args))]).toEqual([args, 7, '', '']);
            expect(person.ran).toEqual([session]);
            expect(asked).toEqual([args]);
        }
    });

    // invariant: a refusal is said before ssh runs: `machines ssh` with no person at the terminal is refused before
    // the engine is asked, exit 2; Spwn closed is exit 3; a refusal of the engine is its own, and nothing runs.
    test('testMachinesSSHAndExecSayARefusalBeforeSshRuns', async () => {
        for (const [args, here, shut, exit, count, says] of [
            [['machines', 'ssh', 'build'], false, false, 2, 0, 'needs a person'],
            [['machines', 'unlock', 'mini'], false, false, 2, 0, 'needs a person'],
            [['machines', 'ssh', 'build'], true, true, 3, 1, 'Spwn is not open'],
            [['machines', 'exec', 'build', '--', 'true'], false, true, 3, 1, 'Spwn is not open'],
            [['machines', 'exec', 'loose', '--', 'true'], false, false, 2, 1, 'loose'],
        ] as const) {
            const asked: string[][] = [];
            const person = new Person({ here });
            const [ended, out, err] = await reachedRun(person, reaching(asked, shut), ...args);
            expect([args, ended, out, asked.length, person.ran]).toEqual([args, exit, '', count, []]);
            expect(err).toContain(says);
        }
    });

    // invariant: a machine name never becomes a flag of ssh: a machine spelled as an option is refused before ssh
    // runs, and an option among the words of `exec` reaches the machine quoted, after `--`, never this Mac's ssh.
    test('a machine named as an option is refused, and an option of exec reaches the machine as a word', async () => {
        const asked: string[][] = [];
        const named = new Person({ here: true });
        const answered: Engine = {
            ask: async (_context, words, each) => {
                asked.push([...words]);
                each({
                    call: 'machines.ssh',
                    document: { address: '192.168.64.9', config: '/state/ssh/config', machine: '-oProxyCommand=x' },
                    words: '',
                });
                await Promise.resolve();
            },
        };
        const [exit, , err] = await reachedRun(named, answered, 'machines', 'ssh', 'build');
        expect(exit).toBe(2);
        expect(err).toContain('-oProxyCommand=x');
        expect(named.ran).toEqual([]);
        const person = new Person({});
        await reachedRun(person, reaching([]), 'machines', 'exec', 'build', '--', '-oProxyCommand=x');
        expect(person.ran).toEqual(["/usr/bin/ssh -F|/state/ssh/config|-T|--|build|'-oProxyCommand=x'"]);
    });

    // invariant: what the engine answers beyond the machine, its address and the configuration reaches no word ssh is
    // handed, so no secret a document carries is put where every process of the computer reads it.
    test('ssh is handed no word of an answer but the machine and its configuration', async () => {
        const secret = `g${'hp_'}${'Q9w8E7r6T5'.repeat(4)}`;
        for (const args of [
            ['machines', 'ssh', 'build'],
            ['machines', 'exec', 'build', '--', 'true'],
            ['machines', 'unlock', 'mini'],
        ]) {
            const person = new Person({ here: true });
            await reachedRun(person, reaching([], false, { token: secret }), ...args);
            expect(person.ran.length).toBe(1);
            expect(person.ran.join('')).not.toContain(secret);
        }
    });
});
