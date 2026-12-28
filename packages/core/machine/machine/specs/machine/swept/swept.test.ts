import { background } from '../../../../../kernel/confirmation/context.ts';
import { personAsked } from '../../../../../kernel/confirmation/known.ts';
import { from } from '../../../../../kernel/failure/mode.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { fake } from '../../../../hypervisor/__tests__/environment/fake.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { image } from '../../../__tests__/machine/gateway.ts';
import { made } from '../../../__tests__/machine/owned.ts';
import { own } from '../../../composition.ts';
import { store, written } from '../../../internal/infrastructure/own/record.ts';

const record = {
    ephemeral: true,
    guest: 'tmp-1-guest',
    id: 'tmp-1',
    image,
    made: '2026-11-30T09:00:00Z',
    name: 'tmp-1',
    system: 'linux',
} as const;

// value: what a person is asked of a cleanup over one stopped throwaway: the word of the refusal, and its mark.
function sweeping() {
    const shelf = inProcess();
    const technology = new Technology({ identity: 'tmp-1-guest', name: 'tmp-1' });
    shelf.plant(store.name, 'tmp-1', written(record));
    const fleet = own({
        clock: () => made,
        open: async () => await Promise.resolve(fake(technology)),
        shelf,
    });
    const question = async (): Promise<readonly [string, string]> => {
        const call = fleet.calls.find((one) => one.meta().name === 'machines.cleanup');
        const refused = await call
            ?.invoke(personAsked(background()), '{}')
            .catch((error: unknown) => error);
        const { mode, seen } = from(refused);
        return [mode.code, seen];
    };
    return { question, shelf };
}

describe('swept', () => {
    test('a person asked of a cleanup is asked again once a machine it deletes is another', async () => {
        // Given - the question of a cleanup, and the same one asked twice
        const { question, shelf } = sweeping();
        const asked = [await question(), await question()];

        // When - tmp-1 is made again under its name
        shelf.plant(store.name, 'tmp-1', written({ ...record, made: '2026-12-01T09:00:00Z' }));
        const [code, seen] = await question();

        // Then - the question carries another mark
        expect(asked[0]).toStrictEqual(asked[1]);
        expect(asked[0]?.[1]).toMatch(/^plan:[0-9a-f]{16}$/u);
        expect([code, seen === asked[0]?.[1]]).toStrictEqual(['confirmation.needed', false]);
    });

    test('a cleanup asks a person nothing over a machine whose creation nothing says', async () => {
        // Given - a throwaway whose record does not say when it was made
        const { question, shelf } = sweeping();
        shelf.plant(store.name, 'tmp-1', written({ ...record, made: 'unknown' }));

        // When - a person at a terminal asks for the cleanup
        const told = await question();

        // Then - it is refused as a doubt, with no question to say yes to
        expect(told).toStrictEqual(['confirmation.untold', '']);
    });
});
