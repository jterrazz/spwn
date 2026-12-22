import { compose, kept } from '@spwn/core/engine/vault';
import type { Keychain } from '@spwn/core/engine/vault';
import { marshal } from '@spwn/core/kernel/call/json';
import { given } from '@spwn/core/kernel/confirmation/confirmation';
import { background } from '@spwn/core/kernel/confirmation/context';
import { from } from '@spwn/core/kernel/failure/mode';
import { inProcess } from '@spwn/core/kernel/record/process';
import { hold } from '@spwn/core/kernel/secret/value';
import { compose as journalOf } from '@spwn/primitives/journal';

import { found } from '../../../__tests__/__setup__/lasting.ts';
import { guarded, One } from '../../../guarded.ts';

const at = '2026-11-30T09:00:00Z';
const clock = { now: () => new Date(at) };
const here = given(background());
const plain = 'the owner typed exactly this phrase';

async function none(): Promise<never> {
    return await Promise.reject(new Error('not asked by this proof'));
}

function keychainOf(): Keychain {
    const items = new Set<string>();
    return {
        add: async (_context, item) => {
            items.add(item);
            return await Promise.resolve(kept);
        },
        drop: async (_context, item) => {
            items.delete(item);
            await Promise.resolve();
        },
        forget: none,
        has: async (_context, item) => await Promise.resolve(items.has(item)),
        keep: none,
        open: none,
    };
}

// value: the calls of a vault as the engine serves them, beside the journal it keeps.
function served() {
    const shelf = inProcess();
    const journal = journalOf(shelf, clock.now);
    const vault = compose({
        clock,
        creation: async (_context, machine) => await Promise.resolve(`${machine}@20261130T000000Z`),
        field: {
            available: async () => await Promise.resolve(true),
            typed: async () =>
                await Promise.resolve(hold('typed', new TextEncoder().encode(plain))),
        },
        keychain: keychainOf(),
        machines: async () => await Promise.resolve(['build']),
        presence: { ask: async () => await Promise.resolve('accepted') },
        shelf,
    });
    return guarded(new One(), background(), {
        calls: [...vault.calls, ...journal.calls],
        keep: journal.keep,
        log: { write: () => undefined },
        now: () => 0,
    });
}

async function asked(calls: ReturnType<typeof served>, name: string, input: unknown) {
    try {
        return await found(calls, name).invoke(here, marshal(input));
    } catch (error) {
        return from(error).mode.code;
    }
}

describe('vaulted', () => {
    test.each(['deploy-token', 'password', 'api-key', 'secret'])(
        'every change of the vault leaves a line naming the secret %s and its machine, and nothing of the value',
        async (secret) => {
            // Given - the vault behind the journal of the engine
            const calls = served();

            // When - a secret is added, approved for a machine, taken back and removed
            await asked(calls, 'vault.add', { name: secret });
            await asked(calls, 'vault.grant', { secret, to: 'build' });
            await asked(calls, 'vault.revoke', { from: 'build', secret });
            await asked(calls, 'vault.remove', { secret });
            const read = await asked(calls, 'journal.show', {});

            // Then - each line holds its call, the two names and how it ended, and no other field
            const line = { actor: 'you', at, outcome: 'done', output: secret, took: 0 };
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

    test('a word the vault does not know is never repeated in the journal, since it may be a value', async () => {
        // Given - a vault that keeps nothing
        const calls = served();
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
