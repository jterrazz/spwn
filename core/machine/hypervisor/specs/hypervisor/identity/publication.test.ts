import { background } from '../../../../../kernel/confirmation/context.ts';
import { identity } from '../../../internal/infrastructure/tart/identity.ts';
import { code } from '../../__setup__/contract.ts';
import { disk } from '../__setup__/disk.adapter.ts';
import { Landing, pathOf } from '../__setup__/landing.adapter.ts';
import { ownTart, told } from '../__setup__/told.ts';

const context = background();

describe('publication', () => {
    test.each([
        { when: 'set', disk: 'stage', acts: ['clone'] },
        { when: 'set', disk: 'base', acts: ['clone', 'delete'] },
        { when: 'rename', disk: 'stage', acts: ['clone', 'set'] },
        { when: 'rename', disk: 'base', acts: ['clone', 'set', 'delete'] },
        { when: 'handoff', disk: 'base', acts: ['clone', 'set', 'rename'] },
    ])(
        'a switch at dispatch or handoff blocks the next step %o',
        async ({ when, disk: target, acts }) => {
            // Given - the source or the new disk moves during executable verification or publication
            const place = await disk();
            const model = new Landing(place, 'base', 'other');
            const [tart] = told((command) => model.answer(command));
            const source = await identity(context, place.files, 'base', true);
            const installed = ownTart();
            tart.reads(place.files).holding({
                installed,
                installs: { installed: async () => await Promise.resolve(installed) },
                sealed: async () => {
                    const last = model.acts.at(-1);
                    if (
                        model.guests.has('other') &&
                        ((last === 'clone' && when === 'set') ||
                            (last === 'set' && when === 'rename'))
                    ) {
                        model.swap(target === 'base' ? 'base' : model.stage);
                    }
                    await Promise.resolve();
                },
            });
            model.after = (verb) => {
                if (verb === 'rename' && when === 'handoff') {
                    model.swap('base');
                }
                return true;
            };

            // When - the adapter gets ready to mutate or return the guest
            const failed = await code(tart.create(context, 'dev', 'base', source));

            // Then - no subsequent setup and only an unchanged stage can be removed
            expect([failed !== '', model.acts]).toStrictEqual([true, [...acts]]);
        },
    );

    test.each(['original', 'substitute'])(
        'a parallel creation is known only while its receipt matches, %s',
        async (occupant) => {
            // Given - a long clone is in progress when another guest is created
            const swapped = occupant === 'substitute';
            const place = await disk();
            const model = new Landing(place, 'base', 'other');
            const entered = Promise.withResolvers<undefined>();
            const release = Promise.withResolvers<undefined>();
            let first = true;
            const [tart] = told(async (command) => {
                if (first && command.args?.[0] === 'clone') {
                    first = false;
                    entered.resolve(undefined);
                    await release.promise;
                }
                return model.answer(command);
            });
            tart.reads(place.files);
            const source = await identity(context, place.files, 'base', true);
            const making = code(tart.create(context, 'dev', 'base', source));
            await entered.promise;

            // When - the other operation publishes and a previously unknown disk may take that name
            const receipt = await tart.create(context, 'lab', 'base', source);
            if (swapped) {
                place.rename(pathOf('lab'), 'outside');
                model.move('other', 'lab');
            }
            release.resolve(undefined);
            const result = await making;

            // Then - only the still proven arrival can be accounted for
            expect([
                Boolean(receipt.identity),
                result !== '',
                model.guests.has('dev'),
                model.acts,
            ]).toStrictEqual([
                true,
                swapped,
                !swapped,
                ['clone', 'set', 'rename', 'clone', ...(swapped ? [] : ['set', 'rename'])],
            ]);
        },
    );

    test('two stages from overlapping clones can land before either has a marker', async () => {
        // Given - the first clone answers only after the second lands
        const place = await disk();
        const model = new Landing(place, 'base');
        const both = Promise.withResolvers<undefined>();
        let count = 0;
        const [tart] = told(async (command) => {
            const result = model.answer(command);
            if (command.args?.[0] === 'clone') {
                count += 1;
                if (count === 2) {
                    both.resolve(undefined);
                }
                await both.promise;
            }
            return result;
        });
        tart.reads(place.files);
        const source = await identity(context, place.files, 'base', true);

        // When - both operations create from the same source
        const [dev, lab] = await Promise.all(
            ['dev', 'lab'].map(async (name) => await tart.create(context, name, 'base', source)),
        );

        // Then - each returns its own receipt
        expect([dev?.identity, lab?.identity, dev?.identity === lab?.identity]).toStrictEqual([
            await tart.identity(context, 'dev'),
            await tart.identity(context, 'lab'),
            false,
        ]);
    });
});
