import { code, devGuest } from '../__setup__/images.ts';
import { listed } from '../__setup__/replaced.ts';
import { asked, cloned, cuts } from './__setup__/cloned.ts';

describe('cloned', () => {
    test.each(cuts)('the next make takes the guest $cut, $at, $end', async (given) => {
        // Given - a clone cut once its guest stood
        const { ask, built, name, technology } = await cloned(given);
        const there = await listed(technology);

        // When - the image is asked for again
        const again = await code(ask(name));

        // Then - the guest left went, and the image is there alone
        expect([there.includes(given.cut), again, await listed(technology)]).toStrictEqual([
            true,
            '',
            [name, 'neighbor'].toSorted(),
        ]);
        expect([...built.made.keys()]).toStrictEqual([]);
    });

    test('an engine that opens removes the build guest a killed one had cloned', async () => {
        // Given - the engine killed between the clone and its mark
        const { built, opens, technology } = await cloned({
            at: 'bare',
            cut: devGuest,
            end: 'killed',
        });

        // When - the next one opens
        await opens();

        // Then - nothing is left
        expect([await listed(technology), [...built.made.keys()]]).toStrictEqual([
            ['neighbor'],
            [],
        ]);
    });

    test('a guest left is said with what takes it away', async () => {
        // Given - a clone whose undo failed
        const { said } = await cloned({ at: 'bare', cut: devGuest, end: 'left' });

        // When - its failure is read
        const words = said.includes(`${devGuest} may still be there. Its record was kept`);

        // Then - the guest is named
        expect(words).toBe(true);
    });

    test('a guest that runs is not taken on the record of a clone', async () => {
        // Given - a guest left with no identity, up since
        const { ask, technology } = await cloned({ at: 'bare', cut: devGuest, end: 'killed' });
        await technology.boot(asked, devGuest, []);

        // When - the image is asked for again
        const refused = await code(ask('dev'));

        // Then - it stays
        expect([refused, await listed(technology)]).toStrictEqual([
            'image.build-left',
            [devGuest, 'neighbor'],
        ]);
    });
});
