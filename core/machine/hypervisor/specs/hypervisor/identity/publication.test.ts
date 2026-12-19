import { background } from '../../../../../kernel/confirmation/context.ts';
import { identity } from '../../../internal/infrastructure/tart/identity.ts';
import { code } from '../../__setup__/contract.ts';
import { disk } from '../__setup__/disk.adapter.ts';
import { Landing } from '../__setup__/landing.adapter.ts';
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
});
