import { fieldOf, loginOf, over } from '@spwn/core/engine/engine';
import { createSystem, realKernel } from '@spwn/core/engine/system';
import type { Kept, KeychainDoor } from '@spwn/core/engine/system/contract';
import { bind, field } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import { marshal } from '@spwn/core/kernel/call/json';
import { given } from '@spwn/core/kernel/confirmation/confirmation';
import { background, managerOutput, recordTarget } from '@spwn/core/kernel/confirmation/context';
import { from } from '@spwn/core/kernel/failure/mode';
import { inProcess } from '@spwn/core/kernel/record/process';
import { wire } from '@spwn/core/kernel/schema/schema';
import { hidden, withoutSecrets } from '@spwn/core/kernel/secret/hidden';
import { compose as journalOf } from '@spwn/primitives/journal';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { found } from '../../../__tests__/__setup__/lasting.ts';
import { guarded, One } from '../../../guarded.ts';

const at = '2026-11-30T09:00:00Z';
const clock = { now: () => new Date(at) };
const here = given(background());
const plain = 'the owner typed exactly this phrase';

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});
const closing: (() => Promise<void> | void)[] = [];
const made: string[] = [];

afterEach(async () => {
    for (const close of closing.splice(0)) {
        await close();
    }
    for (const folder of made.splice(0)) {
        rmSync(folder, { force: true, recursive: true });
    }
});

// value: the folder of state of a proof, held as the engine holds its own, taken away with the proof.
async function stateOf() {
    const temporary = realpathSync(tmpdir());
    const scratch = mkdtempSync(join(temporary, 'vaulted-'));
    made.push(scratch);
    const state = join(scratch, 'state');
    const system = await createSystem(kernel).opened(state, scratch);
    if ('refused' in system) {
        throw new Error(system.refused);
    }
    const folder = await system.local.held(state);
    if (typeof folder === 'string') {
        throw new TypeError(folder);
    }
    return { folder, uid: system.local.uid };
}

async function none(): Promise<never> {
    return await Promise.reject(new Error('not asked by this proof'));
}

// value: what the door answers of an item: it is there, or errSecItemNotFound.
async function told(there: boolean): Promise<Kept<undefined>> {
    return await Promise.resolve(there ? { value: undefined } : { status: -25_300 });
}

// value: the door's keychain acts over the names of the items alone.
function doorOf(): KeychainDoor {
    const items = new Set<string>();
    return {
        add: async (_path, item) => {
            items.add(item);
            return await told(true);
        },
        delete: async (_path, item) => await told(items.delete(item)),
        forget: none,
        holds: async (_path, item) => await told(items.has(item)),
        keep: none,
        read: async () => await Promise.resolve({ value: new TextEncoder().encode(plain) }),
    };
}

// value: the calls of the vault as the engine of a Mac composes and serves them, beside the journal it keeps.
async function served(beside: (vault: readonly Handler[]) => readonly Handler[] = () => []) {
    const { folder, uid } = await stateOf();
    const journal = journalOf(inProcess(), clock.now);
    const core = over(
        {
            clock,
            field: fieldOf({
                available: async () => await Promise.resolve(true),
                typed: async () =>
                    await Promise.resolve({ value: new TextEncoder().encode(plain) }),
            }),
            home: { files: none, path: '/Users/proof' },
            login: loginOf(doorOf()),
            presence: { ask: async () => await Promise.resolve('accepted') },
            started: { pid: 0, since: '', socket: '' },
        },
        {
            fleet: () => ({
                creation: async (_context, machine) =>
                    await Promise.resolve(`${machine}@20261130T000000Z`),
                names: async () => await Promise.resolve(['build']),
                proved: async () => await Promise.resolve(true),
                run: async () => await Promise.resolve({ exit: 0, output: plain }),
                system: async () => await Promise.resolve('linux'),
            }),
        },
    );
    closing.push(await core.remember(folder, uid));
    closing.unshift(async () => {
        await core.end(background());
    });
    const vault = core.calls.filter((one) => one.meta().name.startsWith('vault.'));
    return guarded(new One(), background(), {
        calls: [...vault, ...beside(vault), ...journal.calls],
        keep: journal.keep,
        log: { write: () => undefined },
        now: () => 0,
    });
}

async function asked(calls: Awaited<ReturnType<typeof served>>, name: string, input: unknown) {
    try {
        return await found(calls, name).invoke(here, marshal(input));
    } catch (error) {
        return from(error).mode.code;
    }
}

// value: an act of another brick that hands a word on to the vault, says it in its line, and declares nothing of it.
function lending(vault: readonly Handler[]): readonly Handler[] {
    const lend = bind(
        {
            answers: wire.text(),
            confirm: () => ({ consequence: 'the thing is lent' }),
            errors: [],
            example: 'machines lend thing',
            inputs: { thing: { how: 'argument' } },
            mark: 'confirm',
            name: 'machines.lend',
            summary: 'Lend a thing to a machine.',
        },
        async (context, input) => {
            managerOutput(context, { output: `lent ${input.thing}` });
            recordTarget(context, 'machines.lend', 'build');
            await found(vault, 'vault.grant').invoke(
                context,
                marshal({ secret: input.thing, to: 'build' }),
            );
            return 'lent';
        },
    );
    return [lend];
}

describe('vaulted', () => {
    test('an act that reaches the vault and declares nothing leaves a line that names no secret, whatever its words', async () => {
        // Given - an act of another brick, whose name and inputs say nothing of a secret
        const calls = await served(lending);
        await asked(calls, 'vault.add', { name: 'deploy-token' });

        // When - it hands the name on to the vault, and its line is read
        await asked(calls, 'machines.lend', { thing: 'deploy-token' });
        const read = JSON.stringify(await asked(calls, 'journal.show', {}));
        const line = /\{[^{}]*"machines\.lend"[^{}]*\}/u.exec(read)?.[0] ?? '{}';

        // Then - the line is there with its outcome, and hides what it said and its machine from every reader
        expect(line).toContain('"outcome":"done"');
        expect([field(line, 'output'), field(line, 'target')]).toStrictEqual([hidden, hidden]);
    });

    test.each(['deploy-token', 'password', 'api-key', 'secret'])(
        'every change of the vault leaves a line naming the secret %s and its machine, and nothing of the value',
        async (secret) => {
            // Given - the vault behind the journal of the engine
            const calls = await served();

            // When - a secret is added, approved for a machine, taken back and removed
            await asked(calls, 'vault.add', { name: secret });
            await asked(calls, 'vault.grant', { secret, to: 'build' });
            await asked(calls, 'vault.revoke', { from: 'build', secret });
            await asked(calls, 'vault.remove', { secret });
            const read = await asked(calls, 'journal.show', {});

            // Then - each line holds its call, the two names and how it ended, and no other field
            const line = { actor: 'you', at, outcome: 'done', output: secret, took: 0 };
            expect(JSON.stringify(read)).not.toContain(plain);
            expect(read).toStrictEqual({
                damaged: [],
                lines: [
                    { ...line, call: 'vault.add' },
                    { ...line, call: 'vault.grant', target: 'build' },
                    { ...line, call: 'vault.revoke', target: 'build' },
                    { ...line, call: 'vault.remove' },
                ],
            });
        },
    );

    test('every line the vault leaves is told another device with its time and outcome, and hides both names', async () => {
        // Given - each call of the vault that changes something, with what it is asked
        const calls = await served();
        const inputs: Readonly<Record<string, unknown>> = {
            'vault.add': { name: 'deploy-token' },
            'vault.grant': { secret: 'deploy-token', to: 'build' },
            'vault.revoke': { from: 'build', secret: 'deploy-token' },
            'vault.remove': { secret: 'deploy-token' },
        };
        const metas = calls.map((one) => one.meta());
        const changing = metas.filter((one) => one.plans && one.name.startsWith('vault.'));

        // When - each runs, and the journal is read here, then as the door hands it to another device
        for (const [name, input] of Object.entries(inputs)) {
            await asked(calls, name, input);
        }
        const read = await asked(calls, 'journal.show', {});
        const secret = new Set(metas.filter((one) => one.secret).map((one) => one.name));
        const far = JSON.stringify(withoutSecrets(read, secret));

        // Then - no call is left out, no line is lost, and no name is told
        expect(changing.map((one) => one.name).toSorted()).toStrictEqual(
            Object.keys(inputs).toSorted(),
        );
        expect(far.match(/"outcome":"done"/gu)).toHaveLength(4);
        expect(far.split(hidden)).toHaveLength(7);
        expect(far).not.toMatch(/deploy-token|build/u);
    });

    test('a word the vault does not know is never repeated in the journal, since it may be a value', async () => {
        // Given - a vault that keeps nothing
        const calls = await served();
        const word = 'hunter2-typed-in-the-wrong-place';

        // When - the word is given as a secret, as a machine and as a name of no right form
        await asked(calls, 'vault.remove', { secret: word });
        await asked(calls, 'vault.grant', { secret: word, to: word });
        await asked(calls, 'vault.add', { name: 'deploy-token' });
        await asked(calls, 'vault.grant', { secret: 'deploy-token', to: word });
        await asked(calls, 'vault.add', { name: `${word}!` });
        const read = JSON.stringify(await asked(calls, 'journal.show', {}));

        // Then - each refusal has its line, and none says the word
        expect(read.match(/"outcome":"refused"/gu)).toHaveLength(4);
        expect(read).not.toContain('hunter2');
    });
});
