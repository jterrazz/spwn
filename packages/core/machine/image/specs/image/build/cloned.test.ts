import { asked, cloned, cuts } from '../../../__tests__/image/build/cloned.ts';
import { code, devGuest } from '../../../__tests__/image/images.ts';
import { answering, listed } from '../../../__tests__/image/replaced.ts';

describe('cloned', () => {
    test.each(cuts.filter((one) => one.proved))(
        'the next make takes the guest $cut',
        async (given) => {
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
        },
    );

    test.each(cuts.filter((one) => !one.proved))(
        'with no identity kept, $cut, $at, $end, stays until its name is typed',
        async (given) => {
            // Given - a clone cut once its guest stood, and an engine that opened since
            const { ask, images, name, opens, technology } = await cloned(given);
            const { cut } = given;
            await opens();

            // When - the image is asked for again, then that guest deleted by a person who types its name
            const refused = await code(ask(name));
            const there = await listed(technology);
            await answering(cut, async (context) => await images.delete(context, { image: cut }));

            // Then - nothing took it before
            const gone = await listed(technology);
            expect([refused === '', there.includes(cut), gone.includes(cut)]).toStrictEqual([
                false,
                true,
                false,
            ]);
        },
    );

    test.each([
        ['bare', `Nothing proves it is Spwn's, so it stays until you run`],
        ['marked', 'Its record was kept, so the next build removes it'],
    ] as const)('a guest left %s is said with what takes it away', async (at, way) => {
        // Given - a clone whose undo failed
        const { said } = await cloned({ at, cut: devGuest, end: 'left' });

        // When - its failure is read
        const words = said.includes(`${devGuest} may still be there. ${way}`);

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
