import { settled } from '@spwn/test/double';

import { missingOf } from '../../../engine/engine/contract/scoped.ts';
import { calledBy, callingAs } from '../../../kernel/call/caller.ts';
import type { Caller } from '../../../kernel/call/caller.ts';
import { background } from '../../../kernel/confirmation/context.ts';
import { released } from '../__setup__/machines.ts';
import type { Fleet } from '../__setup__/machines.ts';
import { asking, dev } from './__setup__/asking.ts';
import { applied, looks, scoped } from './__setup__/scoped.ts';

// value: who a call is asked as behind the gate, or who it is refused as and the scope it lacked, when dev claims another name.
async function askers(
    on: Fleet,
    name: string,
    asker = dev,
): Promise<readonly (Caller | string | undefined)[]> {
    const met: (Caller | string | undefined)[] = [];
    const declared = asking(on).named(name);
    const handler = {
        invoke: declared.invoke.bind(declared),
        meta: () => declared.meta(),
    };
    const gate = on.core.gated(
        {
            ...handler,
            invoke: async (context, raw) => {
                met.push(calledBy(context));
                return await handler.invoke(context, raw);
            },
        },
        () => undefined,
        async (context, _meta, _raw, why) => {
            met.push(calledBy(context), missingOf(why));
            await Promise.resolve();
        },
    );
    const claimed = callingAs(background(), { ...asker, name: 'the owner' });
    await gate
        .invoke(claimed, name === 'machines.list' ? '{}' : '{"name":"dev"}')
        .catch(() => undefined);
    return met;
}

afterEach(settled);

describe('named', () => {
    afterEach(released);

    test('a call goes on, or is refused, as the machine the gate read, by its name at that moment', async () => {
        // Given - dev, which may only look
        const on = await scoped(looks);
        await applied(on);

        // When - it looks and is refused a delete, and again under another name
        const before = [await askers(on, 'machines.list'), await askers(on, 'machines.delete')];
        await on.run('machines', 'edit', 'dev', '--name', 'build');
        const after = [await askers(on, 'machines.list'), await askers(on, 'machines.delete')];

        // Then - each says dev's creation and the name it had, never the one it claimed
        expect([before, after]).toStrictEqual([
            [[{ ...dev, name: 'dev' }], [{ ...dev, name: 'dev' }, 'machines:manage']],
            [[{ ...dev, name: 'build' }], [{ ...dev, name: 'build' }, 'machines:manage']],
        ]);
    });

    test('a call refused before any scope is told as the machine too, never by the name it claimed', async () => {
        // Given - dev, and one made before it under the same id
        const on = await scoped(looks);
        await applied(on);
        const gone = { ...dev, creation: 'dev@20200101T000000Z' };

        // When - dev asks what only the Mac may, and the one that is gone asks to look
        const closed = await askers(on, 'extensions.list');
        const stale = await askers(on, 'machines.list', gone);

        // Then - dev has the name it has, and the one that is gone has none
        expect([closed, stale]).toStrictEqual([
            [{ ...dev, name: 'dev' }, undefined],
            [gone, undefined],
        ]);
    });
});
