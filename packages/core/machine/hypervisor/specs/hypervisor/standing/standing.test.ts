import { background } from '../../../../../kernel/confirmation/context.ts';
import { Runner } from '../../../__tests__/environment/runner.adapter.ts';
import { disk } from '../../../__tests__/hypervisor/disk.adapter.ts';
import { HeldInstalls } from '../../../__tests__/hypervisor/installs.adapter.ts';
import { binary, data } from '../../../__tests__/hypervisor/places.ts';
import { hosting, ownTart } from '../../../__tests__/hypervisor/told.ts';
import { standing } from '../../../composition.ts';
import { silent, tartMissing, tartUntrusted, unplaced } from '../../../contract/modes.ts';

const context = background();
const named = 'tart, the program that runs the machines,';

const over = (installs: HeldInstalls) =>
    standing(
        {
            data,
            folder: async () => {
                const empty = await disk();
                return empty.files;
            },
            hosting,
            installs,
            runner: new Runner({}),
        },
        { placing: async () => await Promise.resolve(false) },
    ).broken;

const failing = new HeldInstalls({});
failing.installed = async () => await Promise.reject(new Error('EACCES'));

describe('standing', () => {
    test('the tart of the engine is told missing, not trusted or unreadable at its place, and nothing when it stands', async () => {
        // Given - its own tart in place, absent, another account's, and one that cannot be read
        const places = [
            new HeldInstalls({ [binary]: ownTart() }),
            new HeldInstalls({}),
            new HeldInstalls({ [binary]: { ...ownTart(), owner: 'other' } }),
            failing,
        ];

        // When - each is asked with no refusal
        const said = [];
        for (const installs of places) {
            const found = await over(installs)(context);
            said.push(found === undefined ? undefined : [found.says, found.repair]);
        }

        // Then - each names tart, its state and the repair of its own failure
        expect(said).toStrictEqual([
            undefined,
            [`${named} is missing`, tartMissing.repair],
            [`${named} is not trusted`, tartUntrusted.repair],
            [`${named} cannot be read`, tartUntrusted.repair],
        ]);
    });

    test('a list refused for its tart is told by that failure, and one refused for another reason is not', async () => {
        // Given - a tart that could not be placed, inside another refusal, and a guest that is silent
        const asked = over(new HeldInstalls({}));
        const why = unplaced.because('the release', new Error('no network'));

        // When - each refusal is handed
        const found = await asked(context, silent.because('the list', why));
        const other = await asked(context, silent.of('dev'));

        // Then - the first could not be put in place, with the repair of a placing that failed, and the second is not tart's
        expect(found).toStrictEqual({
            repair: unplaced.repair,
            says: `${named} could not be put in place`,
            why,
        });
        expect(other).toBeUndefined();
    });
});
