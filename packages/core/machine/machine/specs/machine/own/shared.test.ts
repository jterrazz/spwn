import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { image } from '../../../__tests__/machine/gateway.ts';
import { another, owned, pinned } from '../../../__tests__/machine/owned.ts';
import { reachingOn } from '../../../internal/infrastructure/own/reaching.ts';
import { store, written } from '../../../internal/infrastructure/own/record.ts';

const context = background();

// value: whether the host key of a machine is another's too, beside machines that hold these keys, none of them running.
async function shared(keys: readonly string[], spoiled = false): Promise<boolean | string> {
    const shelf = inProcess();
    for (const [at, key] of [pinned, ...keys].entries()) {
        const id = `box-${at}`;
        const made = '2026-11-30T09:00:00Z';
        const held = { host_key: key, id, image, made, name: id, system: 'linux' };
        shelf.plant(store.name, id, written(held));
    }
    if (spoiled) {
        shelf.plant(store.name, 'spoiled', new TextEncoder().encode('{'));
    }
    const reaching = reachingOn(owned(new Technology(), shelf), '');
    try {
        return await reaching.keyShared(context, pinned);
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

describe('shared', () => {
    test('a host key is of one machine only when no other record holds it, and every record can be read', async () => {
        // Given - machines beside one, with keys of their own, with its key, and with a record nobody can read
        const beside: readonly [keys: readonly string[], spoiled?: boolean][] = [
            [[another, '']],
            [[another, pinned]],
            [[another], true],
        ];

        // When - each is asked whether its key is shared
        const answers = await Promise.all(beside.map(async (one) => await shared(...one)));

        // Then - a twin is found though it is stopped, and an unreadable record is not taken for another key
        expect(answers).toStrictEqual([
            false,
            true,
            'a record of another machine cannot be read, and may hold the same host key',
        ]);
    });
});
