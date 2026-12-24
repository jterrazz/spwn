import { settled } from '@spwn/test/double';

import { planning } from '../../../kernel/call/call.ts';
import { background } from '../../../kernel/confirmation/context.ts';
import { library } from '../__setup__/library.ts';
import { fleet, released } from '../__setup__/machines.ts';
import type { Fleet } from '../__setup__/machines.ts';
import { baking } from './__setup__/building.ts';

const input = '{"machinefile":"kit"}';

// value: the core over an image of a registry and the machine lab, stopped, its Library holding the Machinefile `kit`.
async function beside(): Promise<Fleet> {
    return await fleet(
        [
            { name: 'ubuntu', recorded: false, running: false, whole: true },
            { name: 'lab', running: false },
        ],
        { besides: library, guests: baking([]) },
    );
}

// value: the plan of a build of kit, then the build itself, each as its answer or its refusal in words, and whether the
// plan left every row as it was.
async function both(on: Fleet): Promise<{
    readonly call: string;
    readonly plan: string;
    readonly same: boolean;
}> {
    const build = on.calls.find((handler) => handler.meta().name === 'images.build');
    const said = async (context: ReturnType<typeof background>): Promise<string> =>
        await (build?.invoke(context, input) ?? Promise.resolve()).then(() => 'done').catch(String);
    const before = await on.rows();
    const plan = await said(planning(background()));
    const same = Bun.deepEquals(await on.rows(), before);
    return { call: await said(background()), plan, same };
}

afterEach(settled);

describe('held', () => {
    afterEach(released);

    test('a machine renamed to the name a build needs refuses its plan in the words of the build', async () => {
        // Given - the machine lab, named build-kit, its id still lab
        const on = await beside();
        const [exit] = await on.run('machines', 'edit', 'lab', '--name', 'build-kit');

        // When - a build of kit is planned, then asked for
        const { call, plan, same } = await both(on);

        // Then - both say who has the name, and the plan changed nothing
        expect([exit, plan, same]).toStrictEqual([0, call, true]);
        expect(plan).toContain('image.name-held: kit is built in build-kit');
    });

    test('a machine renamed to the name of a copy refuses neither the plan nor the build', async () => {
        // Given - the image kit, built, and the machine lab, named next-kit, its id still lab
        const on = await beside();
        await on.run('images', 'build', 'kit');
        const [exit] = await on.run('machines', 'edit', 'lab', '--name', 'next-kit');

        // When - a new build of kit is planned, then asked for
        const { call, plan, same } = await both(on);

        // Then - both go on, since the guest of lab has another name, over free space no double answers
        const unread = on.unanswered.splice(0);
        expect([exit, plan, call, same]).toStrictEqual([0, 'done', 'done', true]);
        expect(unread.filter((one) => !one.startsWith('/bin/df -Pk '))).toStrictEqual([]);
    });
});
