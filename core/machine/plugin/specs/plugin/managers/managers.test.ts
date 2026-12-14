import { settled } from '@spwn/test/double';

import { inWorld } from '../__setup__/store.ts';

describe('managers', () => {
    afterEach(settled);

    // invariant: `prefer` and `deny`, the keys ADR-030 moved under `managers`, are refused whatever they hold, by the
    // words of the key to write instead, and nothing of them is read.
    test('a Machinefile that writes prefer or deny is refused with the key that replaces it', () => {
        // Given - an Ubuntu of the world, and the keys its brick gives
        const dev = inWorld('linux', { beside: new Map(), store: true });
        const keys = dev.part.keys ?? [];

        // When - each retired key is handed a document
        const said = ['prefer', 'deny'].map(
            (name) => keys.find((one) => one.name === name)?.accepts?.('["uv"]')?.message,
        );

        // Then - each is refused, naming `managers`
        expect(said).toStrictEqual([
            '`prefer` is no key of a Machinefile now: the policy over managers is written under `managers:`, `managers: { prefer: [...] }` (ADR-030)',
            '`deny` is no key of a Machinefile now: the policy over managers is written under `managers:`, `managers: { deny: [...] }` (ADR-030)',
        ]);
    });
});
