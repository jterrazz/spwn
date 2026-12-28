import { planning } from '../../../../../kernel/call/call.ts';
import { progressingOn } from '../../../../../kernel/call/progress.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { fake } from '../../../../hypervisor/__tests__/environment/fake.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { keep, made } from '../../../__tests__/machine/owned.ts';
import { own } from '../../../composition.ts';

const context = background();

describe('preview', () => {
    test('creation resolves the file and skips an unrelated disk without claiming or following', async () => {
        // Given - a recipe and an occupied id outside the fleet
        const shelf = inProcess();
        const technology = new Technology({ name: 'dev' }, { name: 'base', disk: 40 });
        const followed: string[] = [];
        const fleet = own({
            clock: () => made,
            shelf,
            open: async () => await Promise.resolve(fake(technology)),
            machinefiles: {
                promised: async () => await Promise.resolve<'unread' | undefined>(undefined),
                resolved: async () =>
                    await Promise.resolve(
                        new Map([
                            ['image', '"base"'],
                            ['size', '{"disk":"64G"}'],
                        ]),
                    ),
                follow: async (_context, id) => {
                    followed.push(id);
                    await Promise.resolve();
                },
            },
        });
        const create = fleet.calls.find((one) => one.meta().name === 'machines.create');
        const words = '{"name":"Dev","from":"@team/work"}';

        // When - the same request is previewed then executed
        const plan = await create?.invoke(planning(context), words);
        const before = [technology.asked(), await shelf.all(context), [...followed]];
        await create?.invoke(context, words);

        // Then - the preview names the same target, disk and follow and writes nothing
        expect([
            before,
            JSON.stringify(plan).includes('dev-2'),
            JSON.stringify(plan).includes('64'),
            JSON.stringify(plan).includes('@team/work'),
            followed,
            technology.asked()[0],
        ]).toStrictEqual([[[], [], []], true, true, true, ['dev-2'], 'create dev-2 base']);
    });

    test('starting by title previews the id and reports boot before the first host-key read', async () => {
        // Given - a renamed stopped guest with no login pin
        const shelf = inProcess();
        keep(shelf, 'dev', 'linux', 'Work');
        const before = await shelf.all(context);
        const technology = new Technology({ name: 'dev' });
        const fleet = own({
            clock: () => made,
            shelf,
            open: async () => await Promise.resolve(fake(technology)),
        });
        const start = fleet.calls.find((one) => one.meta().name === 'machines.start');
        const steps: string[] = [];

        // When - the same start is previewed then attempted
        const plan = await start?.invoke(planning(context), '{"name":"Work"}');
        const previewed = [technology.asked(), await shelf.all(context)];
        await start?.invoke(
            progressingOn(context, {
                step: (name) => {
                    steps.push(name);
                },
                measure: () => undefined,
            }),
            '{"name":"Work"}',
        );

        // Then - no boot or record change before the act, with milestones visible during the act
        expect([
            previewed,
            JSON.stringify(plan).includes('dev'),
            start?.meta().lasts,
            steps,
        ]).toStrictEqual([[[], before], true, 'operation', ['boot dev', 'verify host key dev']]);
    });
});
