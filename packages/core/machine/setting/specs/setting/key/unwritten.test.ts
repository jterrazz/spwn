import { settled } from '@spwn/test/double';

import { newMachine } from '../../../../../engine/__tests__/extensiontest/machine.adapter.ts';
import { failed as undone } from '../../../../../engine/system/contract/errors.ts';
import { ShutError } from '../../../../../engine/system/contract/shut.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { doorOf, motd, seed } from '../../../__tests__/setting/proofs.ts';
import { Store } from '../../../__tests__/setting/shelf.adapter.ts';
import { over } from '../../../composition.ts';

const context = background();
const root = async () => await Promise.reject(new Error('no root'));

// value: a door whose every write is refused as a disk with no room refuses it.
async function full() {
    return await Promise.reject(undone.because('dev: .motd', new ShutError('room')));
}

describe('unwritten', () => {
    afterEach(settled);

    test('a disk that fills once the plan runs fails its setting alone, in a sentence, and the settings after it run', async () => {
        // Given - a plan of two settings that both can be set, and a disk full by its apply
        const store = new Store({ name: 'timezone', values: [] });
        const home = doorOf(seed({ '.motd': 'outside\n' }));
        const door: typeof home = async (on, machine) =>
            Object.assign(await home(on, machine), { write: full });
        const part = over(store, store, door, [motd]);
        const dev = newMachine('dev', part);
        const wanted = JSON.stringify({ motd: 'hi', timezone: 'utc' });
        const planned = await part.keys?.[0]?.prepare?.(context, dev, wanted, []);
        const [did, failed] = (await planned?.carry?.(context, root)) ?? [];

        // Then - the plan showed both, the second is set, and the sentence holds no code
        expect(planned?.steps).toHaveLength(2);
        expect(did?.map((one) => one.does)).toStrictEqual(['set timezone to utc']);
        expect(failed?.message).toBe(
            'motd: .motd: Spwn cannot manage the file as it is, and left it untouched (the machine could not write .motd); nothing in it was changed. Free some space on its disk, which may be full, then ask again',
        );
        const [kept, zone] = [await store.get('dev', 'motd'), await store.get('dev', 'timezone')];
        expect([kept, zone]).toStrictEqual([
            ['', false],
            ['utc', true],
        ]);
    });
});
