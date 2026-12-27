import { settled } from '@spwn/test/double';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Keychain } from '../../../engine/engine/specs/engine/__setup__/keychain-door.adapter.ts';
import { spoken } from '../../../engine/specs/extensiontest/__setup__/spoken.ts';
import { keychainFile } from '../../../engine/vault/composition.ts';
import { given, named } from '../../../kernel/confirmation/confirmation.ts';
import { background, withCancel } from '../../../kernel/confirmation/context.ts';
import { hold } from '../../../kernel/secret/value.ts';
import { crashed, kept, running } from '../__setup__/kept.ts';
import { debian } from '../__setup__/library.ts';
import { ending, fleet, released } from '../__setup__/machines.ts';
import type { Fleet } from '../__setup__/machines.ts';
import { pairedMac } from '../__setup__/paired.ts';

// value: what the owner of the proof types, made up here and kept nowhere else.
const typed = 'made-up-composed-value-never-real';

const end = '=spwn-end';

type Owned = {
    readonly asks: string[];
    readonly keys: Keychain;
    readonly placed: string[];
    readonly rooted: string[];
};

type Composed = Owned & { readonly on: Fleet; readonly told: string[] };

// value: a Mac whose owner accepts and types one value, and its Linux guests: each time its owner is asked, each value a
// guest was handed on the input of a command, and each step a guest ran as root.
function owned() {
    const keys = new Keychain();
    const asks: string[] = [];
    const placed: string[] = [];
    const rooted: string[] = [];
    const linux = debian(rooted);
    const adds = {
        guests: {
            ...linux,
            answers: (name, command, input) => {
                if (!spoken(command).argv.includes('spwn')) {
                    return linux.answers?.(name, command, input);
                }
                if (input !== '') {
                    placed.push(`${name} ${command.at(-1) ?? ''} ${input.slice(0, -end.length)}`);
                }
                return { errors: '', exit: 0, output: '' };
            },
        },
        world: {
            field: {
                available: async () => await Promise.resolve(true),
                typed: async () => {
                    asks.push('field');
                    return await Promise.resolve(hold('token', new TextEncoder().encode(typed)));
                },
            },
            keychain: keychainFile(keys, '/proof/login.keychain-db'),
            presence: {
                ask: async () => {
                    asks.push('presence');
                    return await Promise.resolve('accepted' as const);
                },
            },
        },
    } satisfies Parameters<typeof fleet>[1];
    return { adds, asks, keys, placed, rooted };
}

// value: the core as the shipped program composes it over `lab`, stopped, and each notice.
async function composed(): Promise<Composed> {
    const { adds, ...mac } = owned();
    const told: string[] = [];
    const on = await fleet([{ name: 'lab', running: false }], adds);
    watch(on, told);
    return { ...mac, on, told };
}

// value: lab, kept running, approved for the secret and started by its owner, then stopped by itself; and what was
// handed and asked until then.
async function crashedLab() {
    const { adds, ...mac } = owned();
    const told: string[] = [];
    const { on, tick } = await kept(100, adds);
    watch(on, told);
    const said = [
        await on.run('vault', 'add', 'token'),
        await on.run('vault', 'grant', 'token', '--to', 'lab'),
        await on.run('servers', 'enable', '--on', 'lab', '--confirm', 'lab'),
        await on.run('machines', 'start', 'lab'),
    ];
    expect(said.map(([exit]) => exit)).toStrictEqual([0, 0, 0, 0]);
    crashed(on, 'lab');
    expect([running(on), mac.placed]).toStrictEqual([['dev'], [`lab token ${typed}`]]);
    return { ...mac, on, tick, told };
}

// value: every notice the engine says, until the proof ends.
function watch(on: Fleet, told: string[]): void {
    const handler = on.calls.find((one) => one.meta().name === 'engine.notices');
    const [context, stop] = withCancel(background());
    const watching = handler?.invoke(context, '{}', (document) => {
        told.push(JSON.stringify(document));
    });
    ending(async () => {
        stop();
        await watching;
    });
}

// value: every byte the core wrote under the home of the proof, as text.
function written(home: string): string {
    return readdirSync(home, { recursive: true, withFileTypes: true })
        .filter((one) => one.isFile())
        .map((one) => readFileSync(join(one.parentPath, one.name), 'latin1'))
        .join('\n');
}

afterEach(settled);

describe('vaulted', () => {
    afterEach(released);

    test('a machine approved while it is stopped is handed the value by its start, and nothing the core ran, said or wrote holds it', async () => {
        // Given - a secret, and lab approved for it while stopped
        const { on, placed, rooted } = await composed();
        const said = [
            await on.run('vault', 'add', 'token'),
            await on.run('vault', 'grant', 'token', '--to', 'lab'),
        ];
        const before = placed.slice();

        // When - it is started, listed, stopped, then revoked and started again
        said.push(
            await on.run('machines', 'start', 'lab'),
            await on.run('vault', 'list'),
            await on.run('machines', 'stop', 'lab', '--yes'),
            await on.run('vault', 'revoke', 'token', '--from', 'lab', '--yes'),
        );

        // Then - it was handed once, by its input alone
        expect(said.map(([exit]) => exit)).toStrictEqual([0, 0, 0, 0, 0, 0]);
        const step = 'lab: /usr/bin/install -d -m 0700 -o admin -g admin /run/spwn-next';
        const made = rooted.filter((line) => line.includes('/run/'));
        expect([before, placed, made]).toStrictEqual([[], [`lab token ${typed}`], [step]]);
        const copies = '"copies":[{"machine":"lab","copy":"ready on the machine"}]';
        expect(said[3]?.join(' ')).toContain(copies);
        const all = JSON.stringify([said, on.asked]) + written(on.home);
        expect(on.asked.some((line) => line.includes('token'))).toBe(true);
        const forms = [typed, Buffer.from(typed).toString('base64')];
        expect(forms.filter((form) => all.includes(form))).toStrictEqual([]);
    });

    test('a start whose keychain is locked starts the machine, and a notice names it and never the secret', async () => {
        // Given - lab approved, then the keychain locked
        const { keys, on, placed, told } = await composed();
        await on.run('vault', 'add', 'token');
        await on.run('vault', 'grant', 'token', '--to', 'lab');
        keys.locked = true;

        // When - it is started
        const [exit, said] = await on.run('machines', 'start', 'lab');

        // Then - it runs, handed nothing, and the start says so too
        expect([exit, placed]).toStrictEqual([0, []]);
        const about = told.filter((one) => one.includes('started without a secret'));
        expect(about).toHaveLength(1);
        const both = [said, ...about];
        const words = 'lab started without a secret you approved';
        expect(both.filter((one) => one.includes(words))).toStrictEqual(both);
        expect(both.join(' ')).not.toContain('token');
    });

    test('testAnAutomaticStartHandsAsEveryStart: a server that comes back by itself is handed its secret again, with nobody asked', async () => {
        // Given - lab, approved, started by its owner, then crashed
        const { asks, on, placed, tick, told } = await crashedLab();
        const before = asks.length;

        // When - the engine starts it again
        await tick();

        // Then - it holds the value again, its owner was asked nothing, and nothing is told
        expect([running(on), placed, asks.length]).toStrictEqual([
            ['dev', 'lab'],
            [`lab token ${typed}`, `lab token ${typed}`],
            before,
        ]);
        expect(told.filter((one) => one.includes('without a secret'))).toStrictEqual([]);
    });

    test('testAnAutomaticStartWithALockedKeychain: a server comes back with no secret, nobody is asked, and one notice says it', async () => {
        // Given - the same machine, and the keychain locked since
        const { asks, keys, on, placed, tick, told } = await crashedLab();
        const before = asks.length;
        keys.locked = true;

        // When - the engine starts it again, then looks twice more
        await tick();
        await tick();
        await tick();

        // Then - it runs, handed nothing more, its owner asked nothing, and told once, the secret never named
        expect([running(on), placed.length, asks.length]).toStrictEqual([
            ['dev', 'lab'],
            1,
            before,
        ]);
        const about = told.filter((one) => one.includes('lab started without a secret'));
        expect(about).toHaveLength(1);
        expect(about.join(' ')).not.toContain('token');
    });

    test('a start asked by a paired Mac hands nothing, runs nothing of it as root, and tells that Mac why', async () => {
        // Given - lab approved while stopped, and a paired Mac
        const { on, placed, rooted } = await composed();
        await on.run('vault', 'add', 'token');
        await on.run('vault', 'grant', 'token', '--to', 'lab');
        const far = await pairedMac(on, (context) => named(given(context), 'lab'));

        // When - that Mac starts it
        const answer = await far('machines.start', { name: 'lab' });

        // Then - it runs with no value, and the answer says so, naming no secret
        expect(answer).toContain('"state":"running"');
        expect(answer).toContain('lab started without a secret you approved: another device asked');
        expect(answer).not.toContain('token');
        expect([placed, rooted.filter((line) => line.includes('/run/'))]).toStrictEqual([[], []]);
    });
});
