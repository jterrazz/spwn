import { settled } from '@spwn/emulate';

import { ending, grounded, systems } from './__setup__/grounded.ts';
import { cat, catInput, started } from './__setup__/started.ts';

// invariant: a signal is answered only where a kernel case proves what it does on both kernels: an interrupt is
// refused, to a group and alone, since no case sends one; a signal to a program whose input holds bytes it may not
// have answered is refused, since the real program may or may not have copied them before it ends; and a program that
// ended before its end was read, or a group one of which did, is refused, since the real runtime reaps it when it gets
// to it.
describe('signals', () => {
    afterEach(settled);

    test.each(systems)(
        '$name: an interrupt to a group or to a program named alone is refused, and the program is left as it was',
        async (at) => {
            // Given - a cat in a session
            const { kernel } = await grounded(at);
            const child = await started(kernel, { ...cat, session: true });

            // When - its group, then the cat alone, is sent an interrupt
            const told = [
                await ending(async () => await kernel.kill(-child.pid, 'SIGINT')),
                await ending(async () => await kernel.kill(child.pid, 'SIGINT')),
            ];

            // Then - each is refused, and the cat still ends by a kill
            expect(
                told.map((each) => each.startsWith('refused: nobody has proven what an interrupt')),
            ).toStrictEqual([true, true]);
            const killed = await kernel.kill(-child.pid, 'SIGKILL');
            const exit = await child.exited;
            expect({ exit, killed }).toStrictEqual({
                exit: { signal: 'SIGKILL' },
                killed: { value: undefined },
            });
        },
    );

    test.each(systems)(
        '$name: a signal to a program whose input holds bytes it has not answered is refused',
        async (at) => {
            // Given - a cat written the input a case hands it, its copy not read back
            const { kernel } = await grounded(at);
            const child = await started(kernel, { ...cat, session: true });
            await child.write(new TextEncoder().encode(catInput));

            // When - it is sent a terminate, then again once its copy is read
            const before = await ending(async () => await kernel.kill(child.pid, 'SIGTERM'));
            const copy = await child.output();
            const after = await kernel.kill(child.pid, 'SIGTERM');

            // Then - the first is refused, the second sent
            expect(before).toMatch(
                /^refused: nobody has proven what a signal to a program whose input/u,
            );
            expect(new TextDecoder().decode(copy)).toBe(catInput);
            const exit = await child.exited;
            expect({ after, exit }).toStrictEqual({
                after: { value: undefined },
                exit: { signal: 'SIGTERM' },
            });
        },
    );

    test.each(systems)(
        '$name: a program that ended before its end was read, or the group it led, is refused',
        async (at) => {
            // Given - a cat ended, its end not read
            const { door, kernel } = await grounded(at);
            const child = await started(kernel, { ...cat, session: true });
            await child.end();
            await child.output();

            // When - the cat, its group and the group number are asked
            const told = [
                await ending(async () => await kernel.kill(child.pid, 0)),
                await ending(async () => await door.getpgid(child.pid)),
                await ending(async () => await kernel.kill(-child.pid, 0)),
            ];
            await child.exited;
            const gone = await kernel.kill(child.pid, 0);

            // Then - the three are refused, and once its end is read the cat is no longer there
            expect(told.map((each) => /ended before its end was read/u.test(each))).toStrictEqual([
                true,
                true,
                true,
            ]);
            expect('errno' in gone ? kernel.named(gone.errno) : gone).toBe('ESRCH');
        },
    );

    test.each(systems)(
        '$name: a number no program of this process was given is refused below the highest pid of every system',
        async (at) => {
            // Given - a machine whose process started nothing
            const { door, kernel } = await grounded(at);

            // When - a number below every system's highest pid, and one past it, are asked
            const told = [
                await ending(async () => await kernel.kill(4321, 0)),
                await ending(async () => await kernel.kill(-4321, 0)),
                await ending(async () => await door.getpgid(4321)),
            ];
            const past = await door.getpgid(2_147_483_647);

            // Then - the first three are refused, the last names nothing
            expect(told.every((each) => each.startsWith('refused: nobody has proven'))).toBe(true);
            expect('errno' in past ? kernel.named(past.errno) : past).toBe('ESRCH');
        },
    );

    test.each(systems)('$name: a signal no case sends is refused', async (at) => {
        // Given - a cat in a session
        const { kernel } = await grounded(at);
        const child = await started(kernel, { ...cat, session: true });

        // When - it is sent a hang-up, a name no kernel contract gives
        const told = await ending((): unknown =>
            Reflect.apply(kernel.kill, kernel, [child.pid, 'SIGHUP']),
        );

        // Then - it is refused, and the cat still ends by a kill
        expect(told).toMatch(/^refused: nobody has proven what the signal SIGHUP answers/u);
        await kernel.kill(child.pid, 'SIGKILL');
        const exit = await child.exited;
        expect(exit).toStrictEqual({ signal: 'SIGKILL' });
    });
});
