import { held as failure } from '../../../../../kernel/failure/failure.ts';
import { asked, cloned, cuts } from '../../../__tests__/image/build/cloned.ts';
import { bookOn, code, devFile, devGuest } from '../../../__tests__/image/images.ts';
import { answering, held, listed } from '../../../__tests__/image/replaced.ts';

const removal = (guest: string): string =>
    `\`TART_HOME=~/.local/share/spwn-next/vms ~/.local/share/spwn-next/tart/tart.app/Contents/MacOS/tart delete ${guest}\``;

describe('named', () => {
    test.each(cuts)(
        'the list and doctor name $cut, $at, $end, and a typed delete takes it',
        async (given) => {
            // Given - a clone cut once its guest stood
            const { doctor, images, name, shelf, technology } = await cloned(given);
            const { cut, end } = given;

            // When - it is looked for, then deleted by its own name
            const { images: rows } = await images.list(asked, {});
            const row = rows.find((one) => one.name === cut);
            const needs = await doctor();
            const deleted = await code(
                answering(cut, async (context) => await images.delete(context, { image: cut })),
            );

            // Then - it is named with a way out, and nothing else went: a killed build leaves its build guest beside its copy
            const [, kept] = await bookOn(shelf).get(asked, cut);
            expect([
                row?.state,
                needs.length,
                needs.every((one) => one.says.includes(cut)),
                deleted,
                kept,
            ]).toStrictEqual(['interrupted', 1, true, '', false]);
            expect(row?.repair).toMatch(
                /spwn-next images (?:build machines\/dev\.yaml|delete|update)/u,
            );
            const there = await listed(technology);
            const kill = cut === 'next-dev' && end === 'killed' ? [devGuest] : [];
            const image = cut.startsWith('next-') ? [name] : [];
            expect(there).toStrictEqual(['neighbor', ...kill, ...image].toSorted());
        },
    );

    test.each([
        ['dev, never held,', false, 'Your images and machines stay.'],
        ['dev, held,', true, `Then run \`spwn-next images build ${devFile}\`.`],
    ])(
        'the build guest of %s with no record is said by the list and doctor',
        async (_, has, next) => {
            // Given - a guest a person made under its name, which nothing records
            const { doctor, images, technology } = await held(has ? 'dev' : 'macos');
            await technology.create(asked, devGuest, 'neighbor');

            // When - it is looked for
            const { images: rows } = await images.list(asked, {});
            const row = rows.find((one) => one.name === devGuest);
            const needs = await doctor();

            // Then - both say it is not Spwn's, and what removes it
            const said = needs.some((one) => one.says.includes(devGuest));
            expect([
                row?.state,
                said,
                row?.repair?.includes(removal(devGuest)),
                row?.repair?.endsWith(next),
            ]).toStrictEqual(['interrupted', true, true, true]);
        },
    );

    test('with no record it is a stranger, and each refusal says what removes it', async () => {
        // Given - the guest of a clone, and no record of it
        const { built, images, technology } = await cloned({
            at: 'bare',
            cut: devGuest,
            end: 'killed',
        });
        built.made.clear();

        // When - the image is built, and that guest deleted by its name
        const refused = await Promise.all(
            [
                images.build(asked, { machinefile: devFile }),
                images.judged(asked, { image: devGuest }),
                images.delete(asked, { image: devGuest }),
            ].map(async (one) => {
                const [settled] = await Promise.allSettled([one]);
                return settled.status === 'rejected' ? failure(settled.reason) : undefined;
            }),
        );

        // Then - each is refused with the command that frees the name, and the guest stays
        expect(refused.map((one) => one?.mode.code)).toStrictEqual([
            'image.name-held',
            'image.occupied',
            'image.occupied',
        ]);
        const unsaid = refused.filter((one) => one?.repair.includes(removal(devGuest)) !== true);
        expect(unsaid).toStrictEqual([]);
        const there = await listed(technology);
        expect(there).toStrictEqual([devGuest, 'neighbor']);
    });
});
