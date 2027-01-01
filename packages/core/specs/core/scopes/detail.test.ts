import { settled } from '@spwn/test/double';

import { strict } from '../../../extension/strict.ts';
import { detail } from '../../../machine/machine/contract/documents.ts';
import { toldOf } from '../../../machine/scope/contract/detail.ts';
import { ask } from '../__setup__/ask.ts';
import { released } from '../__setup__/machines.ts';
import type { Fleet } from '../__setup__/machines.ts';
import { applied, guards, lay, looks, manages, scoped } from './__setup__/scoped.ts';

async function shown(on: Fleet) {
    const { protected: guarded, scope } = strict(await ask(on, 'machines', 'show', 'dev'), detail);
    return { guarded, scope };
}

afterEach(settled);

describe('detail', () => {
    afterEach(released);

    test('the details of a machine say what it was given, and nothing of one that only looks', async () => {
        // Given - a machine whose file gives a scope and protects it, not applied yet
        const on = await scoped(`${manages}${guards}`);
        const before = await shown(on);

        // When - its file is applied, then gives no more than a look
        await applied(on);
        const given = await shown(on);
        lay(on, looks);
        await applied(on);

        // Then - each answer is what the machine holds at that moment, never what a file would give
        expect(before).toStrictEqual({ guarded: undefined, scope: undefined });
        expect(given).toStrictEqual({ guarded: true, scope: 'machines:manage' });
        await expect(shown(on)).resolves.toStrictEqual({ guarded: undefined, scope: undefined });
    });

    test('scopes that cannot be read, or are in doubt, are unknown and never nothing', async () => {
        // Given - a store that fails, and a machine in doubt
        const failed = toldOf(Promise.reject(new Error('the disk failed')));
        const doubted = toldOf(
            Promise.resolve({ doubted: true, guarded: true, scope: 'machines:view' }),
        );

        // Then - both say they cannot tell, and what is known stays said
        await expect(failed).resolves.toStrictEqual({ scope: 'unknown' });
        await expect(doubted).resolves.toStrictEqual({ protected: true, scope: 'unknown' });
    });
});
