import { settled } from '@spwn/test/double';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Keychain } from '../../../engine/engine/specs/engine/__setup__/keychain-door.adapter.ts';
import { spoken } from '../../../engine/specs/extensiontest/__setup__/spoken.ts';
import { keychainFile } from '../../../engine/vault/composition.ts';
import { background, withCancel } from '../../../kernel/confirmation/context.ts';
import { hold } from '../../../kernel/secret/value.ts';
import { debian } from '../__setup__/library.ts';
import { ending, fleet, released } from '../__setup__/machines.ts';
import type { Fleet } from '../__setup__/machines.ts';

const decoder = new TextDecoder();

// value: what the owner of the proof types, made up here and kept nowhere else.
const typed = 'made-up-composed-value-never-real';

const end = '=spwn-end';

type Composed = {
    readonly keys: Keychain;
    readonly on: Fleet;
    readonly placed: string[];
    readonly told: string[];
};

// value: the core as the shipped program composes it over `lab`, stopped, whose owner accepts and types one value; each
// value a guest was handed on the input of a command, and each notice.
async function composed(): Promise<Composed> {
    const keys = new Keychain();
    const placed: string[] = [];
    const told: string[] = [];
    const linux = debian([]);
    const on = await fleet([{ name: 'lab', running: false }], {
        guests: {
            ...linux,
            answers: (name, command) =>
                spoken(command).argv.includes('spwn')
                    ? { errors: '', exit: 0, output: '' }
                    : linux.answers?.(name, command),
            given: (name, command, input) => {
                const plain = decoder.decode(input.reveal()).slice(0, -end.length);
                placed.push(`${name} ${command.at(-1) ?? ''} ${plain}`);
            },
        },
        world: {
            field: {
                available: async () => await Promise.resolve(true),
                typed: async () =>
                    await Promise.resolve(hold('token', new TextEncoder().encode(typed))),
            },
            keychain: keychainFile(keys, '/proof/login.keychain-db'),
            presence: { ask: async () => await Promise.resolve('accepted') },
        },
    });
    watch(on, told);
    return { keys, on, placed, told };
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

describe('vaulted', () => {
    afterEach(async () => {
        settled();
        await released();
    });

    test('a machine approved while it is stopped is handed the value by its start, and nothing the core ran, said or wrote holds it', async () => {
        // Given - a secret, and lab approved for it while stopped
        const { on, placed } = await composed();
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
        expect([before, placed]).toStrictEqual([[], [`lab token ${typed}`]]);
        const all = JSON.stringify([said, on.asked]) + written(on.home);
        expect(on.asked.some((line) => line.includes('token'))).toBe(true);
        expect(all).not.toContain(typed);
        expect(all).not.toContain(Buffer.from(typed).toString('base64'));
    });

    test('a start whose keychain is locked starts the machine, and a notice names it and never the secret', async () => {
        // Given - lab approved, then the keychain locked
        const { keys, on, placed, told } = await composed();
        await on.run('vault', 'add', 'token');
        await on.run('vault', 'grant', 'token', '--to', 'lab');
        keys.locked = true;

        // When - it is started
        const [exit] = await on.run('machines', 'start', 'lab');

        // Then - it runs, handed nothing
        expect([exit, placed]).toStrictEqual([0, []]);
        const about = told.filter((one) => one.includes('started without a secret'));
        expect(about).toHaveLength(1);
        expect(about[0]).toContain('lab');
        expect(about[0]).not.toContain('token');
    });
});
