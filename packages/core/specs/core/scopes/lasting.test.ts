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

// value: a copy of dev into lab, or a session in the machine named, that begins and ends only when it is cut, and
// whether it was. A session follows: its answer is told before it ends.
async function under(on: Fleet, kind: 'copy' | 'session', machine = 'lab') {
    const { named, through } = asking(on);
    const began = Promise.withResolvers<true>();
    const did = { cut: false };
    const copies = kind === 'copy';
    const lasts: Handler = {
        invoke: async (context) => {
            began.resolve(true);
            await new Promise<true>((resolve) => {
                context.signal.addEventListener('abort', () => {
                    did.cut = true;
                    resolve(true);
                });
            });
            return copies ? { ...between, bytes: 1 } : {};
        },
        meta: () =>
            copies
                ? named('machines.cp').meta()
                : { ...named('machines.ssh').meta(), follows: true },
    };
    const ended = through(lasts, copies ? between : { machine });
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

    test.each(
        (['copy', 'session'] as const).flatMap((kind) => [
            [kind, 'its scope is withdrawn', withdrawn, 'engine.scope-missing'] as const,
            [kind, 'its file is no longer followed', followed, 'engine.scope-missing'] as const,
            [kind, 'the other is given a higher scope', raised, 'engine.higher-scope'] as const,
            [kind, 'the other is given a secret', secret, 'engine.holds-secret'] as const,
            [kind, 'the other is deleted', deleted, 'machine.no-machine'] as const,
        ]),
    )('a %s under way ends at once when %s', async (kind, _what, happens, code) => {
        // Given - dev, which may use, is at work in lab
        const on = await scoped(uses, pair, { ...makes, world: owner() });
        await applied(on);
        const { did, ended } = await under(on, kind);

        // When - what let it is over
        await happens(on);

        // Then - it is cut, and dev reads why
        await expect(ended).resolves.toContain(code);
        expect(did.cut).toBe(true);
    });

    test('a session ends once the name it was asked by is the name of another machine', async () => {
        // Given - dev, which may use, is in the machine named work, whose name then goes to box
        const box = { name: 'box', running: false, whole: true };
        const on = await scoped(uses, [...pair, box], makes);
        await applied(on);
        await on.run('machines', 'edit', 'lab', '--name', 'work', '--yes');
        const { did, ended } = await under(on, 'session', 'work');
        await on.run('machines', 'edit', 'lab', '--name', 'other', '--yes');
        await on.run('machines', 'edit', 'box', '--name', 'work', '--yes');

        // When - a scope changes, so each call under way is judged again
        await gives(on, 'box', uses);

        // Then - it is cut, as the machine it was in no longer has that name
        await expect(ended).resolves.toContain('machine.no-machine');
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
