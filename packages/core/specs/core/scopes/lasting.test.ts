import { settled } from '@spwn/test/double';

import { Keychain } from '../../../engine/engine/__tests__/engine/keychain-door.adapter.ts';
import { lookingOnly } from '../../../engine/engine/contract/scoped.ts';
import { keychainFile } from '../../../engine/vault/composition.ts';
import type { Handler } from '../../../kernel/call/call.ts';
import { background } from '../../../kernel/confirmation/context.ts';
import { hold } from '../../../kernel/secret/value.ts';
import { released } from '../__setup__/machines.ts';
import type { Fleet, Options } from '../__setup__/machines.ts';
import { asking } from './__setup__/asking.ts';
import { applied, gives, lay, manages, scoped, uses } from './__setup__/scoped.ts';

const pair = [
    { name: 'dev', running: false },
    { name: 'lab', running: false, whole: true },
    { name: 'base', recorded: false, running: false, whole: true },
];
const makes = { guests: { registry: 'base', resizes: true } };
const between = { destination: 'lab:/tmp/b', source: 'dev:/tmp/a' };

// value: a Mac whose owner types a value made up here, and accepts what it is asked.
function owner(): NonNullable<Options['world']> {
    return {
        field: {
            available: async () => await Promise.resolve(true),
            typed: async () =>
                await Promise.resolve(hold('token', new TextEncoder().encode('made-up-value'))),
        },
        keychain: keychainFile(new Keychain(), '/proof/login.keychain-db'),
        presence: { ask: async () => await Promise.resolve('accepted' as const) },
    };
}

// value: a copy of dev into lab that begins and ends only when it is cut, and whether it was.
async function copying(on: Fleet) {
    const { named, through } = asking(on);
    const began = Promise.withResolvers<true>();
    const did = { cut: false };
    const copy: Handler = {
        invoke: async (context) => {
            began.resolve(true);
            await new Promise<true>((resolve) => {
                context.signal.addEventListener('abort', () => {
                    did.cut = true;
                    resolve(true);
                });
            });
            return { bytes: 1, destination: 'lab:/tmp/b', source: 'dev:/tmp/a' };
        },
        meta: () => named('machines.cp').meta(),
    };
    const ended = through(copy, between);
    await began.promise;
    return { did, ended };
}

const withdrawn = async (on: Fleet): Promise<void> => {
    lay(on, 'poem: hello\n');
    await applied(on);
};
const raised = async (on: Fleet): Promise<void> => {
    await gives(on, 'lab', manages);
};
const deleted = async (on: Fleet): Promise<void> => {
    await on.run('machines', 'delete', 'lab', '--confirm', 'lab');
};
const secret = async (on: Fleet): Promise<void> => {
    await on.run('vault', 'add', 'token');
    await on.run('vault', 'grant', 'token', '--to', 'lab');
};
const followed = async (on: Fleet): Promise<void> => {
    await on.run('machinefile', 'unfollow', '--on', 'dev', '--yes');
};

afterEach(settled);

describe('lasting', () => {
    afterEach(released);

    test.each([
        ['its scope is withdrawn', withdrawn, 'engine.scope-missing'],
        ['its file is no longer followed', followed, 'engine.scope-missing'],
        ['the other is given a higher scope', raised, 'engine.higher-scope'],
        ['the other is given a secret', secret, 'engine.holds-secret'],
        ['the other is deleted', deleted, 'machine.no-machine'],
    ])('a copy under way ends at once when %s', async (_what, happens, code) => {
        // Given - dev, which may use, copies into lab
        const on = await scoped(uses, pair, { ...makes, world: owner() });
        await applied(on);
        const { did, ended } = await copying(on);

        // When - what let it is over
        await happens(on);

        // Then - it is cut, and dev reads why
        await expect(ended).resolves.toContain(code);
        expect(did.cut).toBe(true);
    });

    test('a copy nobody cuts answers what the call says', async () => {
        // Given - dev, which may use
        const on = await scoped(uses, pair);
        await applied(on);
        const { named, through } = asking(on);

        // When - a copy ends by itself
        const said = await through(
            {
                invoke: async () => await Promise.resolve({ ...between, bytes: 3 }),
                meta: () => named('machines.cp').meta(),
            },
            between,
        );

        // Then - dev reads its answer
        expect(JSON.parse(said)).toStrictEqual({ ...between, bytes: 3 });
    });

    test('a call let past the cap is judged by the scope of its machine, every other may only look', async () => {
        // Given - dev may manage, and asks where ssh alone is let past
        const on = await scoped(manages, pair);
        await applied(on);
        const { calls } = asking(on);
        const capped = lookingOnly(background(), ['machines.ssh']);

        // When - it asks for a session, then a start
        const entered = await calls('machines.ssh', { machine: 'lab' }, capped);
        const started = await calls('machines.start', { name: 'lab' }, capped);

        // Then - the first meets a machine that is stopped, the second the scope
        expect(entered).toContain('machine.not-running');
        expect(started).toContain('dev needs machines:use');
    });

    test('a secret keeps a machine from the others, never from itself', async () => {
        // Given - dev may use, and nobody can tell which machine holds a secret
        const document = new TextEncoder().encode('{"kind":"vault-book","secrets":42}');
        const planted = [{ document, key: 'book', store: 'vault.book' }];
        const on = await scoped(uses, pair, { planted });
        await applied(on);
        const { calls } = asking(on);

        // When - it asks for a session in itself, then in lab
        const own = await calls('machines.ssh', { machine: 'dev' });
        const other = await calls('machines.ssh', { machine: 'lab' });

        // Then - lab alone is kept from it
        expect(own).toContain('machine.not-running');
        expect(other).toContain('engine.holds-secret');
    });
});
