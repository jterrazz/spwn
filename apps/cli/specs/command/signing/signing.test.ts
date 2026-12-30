import { login } from '@spwn/core';
import { realKernel } from '@spwn/core/engine/system';
import { Program } from '@spwn/core/kernel/command/command';
import { parse } from '@spwn/core/kernel/command/words';
import { background } from '@spwn/core/kernel/confirmation/context';
import { unpinned } from '@spwn/core/machine/machine/contract/modes';
import { declared, standing } from '@spwn/engine/declared';
import { codeExpired } from '@spwn/extensions/accounts/contract/signins';
import { describe, expect, test } from 'vitest';

import { Run } from '../../../application/command/run.ts';
import type { Engine } from '../../../application/gateway/engine.ts';
import { pipe } from '../../../infrastructure/outbound/terminal/terminal.ts';
import { drawn, refusing, sayings } from '../__setup__/run.ts';
import { Person } from '../__setup__/seat.adapter.ts';

// value: the calls the program declares, and the refusal of a sign-in that a person being there answers.
const program = new Program({
    calls: declared(
        realKernel((code) => {
            throw new Error(`the process was asked to end with ${String(code)}`);
        }),
    ),
    name: 'spwn-next',
});
const [question] = standing;

const typed = ['accounts', 'sign-in', 'lamp', '--on', 'build'] as const;
const session = ['lamp', 'login', "it's; $(id)"] as const;

// value: what the engine answers a sign-in: the words to open at the terminal, or the code of one it ran itself.
const opens = { code: '', label: 'Lamp', machine: 'build', provider: 'lamp', session };
const signedIn = { label: 'Lamp', machine: 'build', provider: 'lamp', who: 'ada' };

// value: the sign-in the machine lists beside another, `lamp` signed out unless it says otherwise.
type Found = { readonly provider?: string; readonly state?: string };

// value: an engine that refuses a sign-in nobody is said to be there for, unless it answers a code, answers it so
// otherwise, then reaches `build`, or refuses it as unpinned; every words it was asked.
function engine(asked: string[][], document: unknown, reaches = true, found: Found = {}): Engine {
    return {
        ask: async (_context, words, each) => {
            asked.push([...words]);
            await Promise.resolve();
            if (words[1] === 'list') {
                const signins = [
                    { provider: 'other', state: 'signed-out' },
                    { provider: 'lamp', state: 'signed-out', ...found },
                ];
                each({ call: 'accounts.list', document: { signins }, words: '' });
                return;
            }
            if (words[0] === 'accounts') {
                const [, options] = parse(words, new Set(['attended']));
                if (document === opens && !options.has('attended')) {
                    throw question.refused.of('lamp');
                }
                each({ call: 'accounts.sign-in', document, words: '' });
                return;
            }
            if (!reaches) {
                throw unpinned.of('build');
            }
            each({
                call: 'machines.exec',
                document: {
                    address: '192.168.64.9',
                    config: '/state/ssh/config',
                    machine: 'build',
                },
                words: '',
            });
        },
    };
}

type Ended = {
    readonly asked: readonly string[][];
    readonly err: string;
    readonly exit: number;
    readonly out: string;
    readonly ran: readonly string[];
    readonly told: readonly string[];
};

async function signIn(
    given: {
        readonly document?: unknown;
        readonly exits?: number;
        readonly found?: Found;
        readonly here: boolean;
        readonly on?: true;
        readonly reaches?: boolean;
        readonly refusal?: Error;
    },
    ...args: readonly string[]
): Promise<Ended> {
    const said = sayings();
    const { data, drawn: out, errors, out: written } = drawn(said, pipe);
    const person = new Person({ exits: given.exits ?? 7, here: given.here });
    const asked: string[][] = [];
    const run = new Run({
        data,
        drawn: out,
        engine:
            given.refusal === undefined
                ? engine(asked, given.document ?? opens, given.reaches, given.found)
                : refusing(given.refusal),
        name: 'spwn-next',
        inputs: (name) =>
            program.calls.find((call) => call.meta().name === name)?.meta().inputs ?? [],
        named: (words) => program.named(words),
        ...(given.on === undefined ? {} : { on: () => [true, true] as const }),
        needsTerminal: said['needs-terminal'],
        questions: standing,
        seat: person,
        login,
    });
    const exit = await run.do(background(), args);
    return { asked, err: errors.said, exit, out: written.said, ran: person.ran, told: person.told };
}

describe('signing', () => {
    test('a sign-in runs the words the engine answered on the machine, with a terminal, and exits with what they exited with', async () => {
        // Given - a person at the terminal, and a service that asks its questions there
        const ended = await signIn({ here: true }, ...typed);

        // Then - the engine refuses, is asked again with a person there, then reaches the machine as `machines exec` does
        expect(ended.asked).toStrictEqual([
            [...typed],
            [...typed, '--attended'],
            ['machines', 'exec', 'build', '--', ...session],
            ['accounts', 'list', '--on', 'build'],
        ]);

        // Then - ssh ran once with a terminal, each word quoted whole
        const [ran = ''] = ended.ran;
        expect([
            ended.ran.length,
            ran.startsWith('/usr/bin/ssh -F|/state/ssh/config|-t|--|build|'),
            ran.endsWith(String.raw`'lamp' 'login' 'it'\''s; $(id)'`),
        ]).toStrictEqual([1, true, true]);

        // Then - what is said before and after never says it signed in, and the exit is the service's
        expect(ended.told).toStrictEqual([
            'Signing build in to Lamp. Answer it here: nothing of what is said is kept.',
            'The sign-in to Lamp is over. To know how it ended, go back to the window or run: spwn-next accounts list --service lamp --on build',
        ]);
        expect([ended.exit, ended.out, ended.err]).toStrictEqual([7, '', '']);
    });

    test('a sign-in the machine then says is in is told so, without the account', async () => {
        // Given - a service whose sign-in succeeds at the terminal
        const ended = await signIn(
            { exits: 0, found: { state: 'signed-in' }, here: true },
            ...typed,
        );

        // Then - the last sentence says so
        expect(ended.told.at(-1)).toBe('build is signed in to Lamp.');
        expect(ended.exit).toBe(0);
    });

    test('another service signed in on the machine is never taken for this one', async () => {
        // Given - a machine whose list of sign-ins holds one, and not the one asked
        const ended = await signIn(
            { found: { provider: 'radio', state: 'signed-in' }, here: true },
            ...typed,
        );

        // Then - nothing says this one is
        expect(ended.told.at(-1)).toContain('The sign-in to Lamp is over.');
    });

    test('a code that ran out says the command to type again, with the service and the machine of this one', async () => {
        // Given - a refusal whose words hold a place for each
        const ended = await signIn(
            { here: false, on: true, refusal: codeExpired.of('GitHub') },
            ...typed,
        );

        // Then - the command is whole
        expect(ended.err).toContain('accounts sign-in lamp --on build');
        expect(ended.err).not.toMatch(/<service>|<machine>/u);
    });

    test('a sign-in is never opened with nobody there', async () => {
        // Given - no person at the terminal, then words that say one is
        const script = await signIn({ here: false }, ...typed);
        const lying = await signIn({ here: false }, ...typed, '--attended');

        // Then - the engine's refusal stands, nobody is said to be there and nothing opens
        expect([script.exit, script.asked, script.ran, script.told]).toStrictEqual([
            2,
            [[...typed]],
            [],
            [],
        ]);
        expect(script.err).toContain('no person was at one to answer');

        // Then - words that say a person is there are refused before the engine is asked
        expect([lying.exit, lying.asked, lying.ran]).toStrictEqual([2, [], []]);
        expect(lying.err).toContain('needs a person');
    });

    test('with --json at a terminal, a sign-in is refused because a program reads the answer', async () => {
        // Given - a person at the terminal whose words ask for data, one of them saying a person is there
        const plain = await signIn({ here: true }, ...typed, '--json');
        const saying = await signIn({ here: true }, ...typed, '--attended', '--json');

        // Then - the engine is asked once, nothing opens, and the reason is --json, never that nobody is there
        const refused = [plain, saying].map((one) => [one.exit, one.asked, one.ran, one.told]);
        const told = [2, [[...typed]], [], []];
        expect(refused).toStrictEqual([told, told]);
        expect(`${plain.out}${plain.err}`).toContain('--json gives the answer to a program');
        expect(`${saying.out}${saying.err}`).toBe(`${plain.out}${plain.err}`);
    });

    test('a machine ssh never reached is said so, and never that the sign-in is over', async () => {
        // Given - an ssh that ends with the exit it keeps for itself
        const ended = await signIn({ exits: 255, here: true }, ...typed);

        // Then - the last sentence names the machine and what to run again
        expect([ended.exit, ended.told.at(-1)]).toStrictEqual([
            255,
            'ssh did not reach build, or lost it before the sign-in to Lamp ended. Once the machine answers, run it again: spwn-next accounts sign-in lamp --on build',
        ]);
    });

    test('a sign-in runs nothing when the machine can no longer be reached', async () => {
        // Given - a machine whose host key is no longer pinned once the sign-in was answered
        const ended = await signIn({ here: true, reaches: false }, ...typed);

        // Then - the machine is what is refused, before a word is said or ssh runs
        expect([ended.exit, ended.ran, ended.told]).toStrictEqual([2, [], []]);
        expect(ended.err).toContain('build');
    });

    test('a refused login is never announced as a session', async () => {
        // Given - the service supplied a word that cannot be carried as an argument
        const document = { ...opens, session: ['lamp', 'bad\0word'] };
        const ended = await signIn({ document, here: true }, ...typed);

        // Then - the command is refused before a session is announced or started
        expect([ended.exit, ended.ran, ended.told]).toStrictEqual([2, [], []]);
    });

    test('a sign-in the engine ran itself is left as it was', async () => {
        // Given - a service the engine runs itself, which answered who is signed in
        const ended = await signIn({ document: signedIn, here: true }, ...typed);

        // Then - who it is is drawn, and no session opens
        expect([ended.exit, ended.ran, ended.told]).toStrictEqual([0, [], []]);
        expect(ended.out).toContain('ada');
    });

    test('the sign-in retry puts the terminal switch before the separator', async () => {
        // Given - a sign-in that requires a person, with an explicit end of options
        const result = await signIn({ here: true }, ...typed, '--');

        // Then - only the option added to the sign-in changes
        expect(result.asked.slice(0, 2)).toStrictEqual([
            [...typed, '--'],
            [...typed, '--attended', '--'],
        ]);
        expect(result.exit).toBe(7);
    });

    test('a forwarded switch never answers a question about this terminal', async () => {
        // Given - the words after the separator include the switch that a terminal supplies
        const args = [...typed, '--', '--attended'];
        const script = await signIn({ here: false }, ...args);
        const data = await signIn({ here: true }, '--json', ...args);

        // Then - the engine receives the original words and no interactive session opens
        expect([script, data].map(({ exit, asked, ran }) => [exit, asked, ran])).toStrictEqual([
            [2, [args], []],
            [2, [args], []],
        ]);
    });
});
