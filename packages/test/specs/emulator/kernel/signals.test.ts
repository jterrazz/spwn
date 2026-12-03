import { integration } from '../kernel.specification.ts';
import { ending, grounded, systems } from './__setup__/grounded.ts';
import { cat, catInput, started } from './__setup__/started.ts';

// invariant: a signal is answered only where a kernel case proves what it does on both kernels: an interrupt is
// refused, to a group and alone, since no case sends one; a signal to a program whose input holds bytes it may not
// have answered is refused, since the real program may or may not have copied them before it ends; and a program that
// ended before its end was read, or a group one of which did, is refused, since the real runtime reaps it when it gets
// to it.
describe('signals', () => {
    test.each(systems)(
        '$name: an interrupt to a group or to a program named alone is refused, and the program is left as it was',
        async (at) => {
            // Given - a cat in a session
            const result = await integration.call(async (machines) => {
                const { kernel } = await grounded(at, machines);
                const child = await started(kernel, { ...cat, session: true });

                // When - its group, then the cat alone, is sent an interrupt
                const told = [
                    await ending(async () => await kernel.kill(-child.pid, 'SIGINT')),
                    await ending(async () => await kernel.kill(child.pid, 'SIGINT')),
                ];
                const killed = await kernel.kill(-child.pid, 'SIGTERM');
                const exit = await child.exited;
                return { exit, killed, told };
            });

            // Then - each is refused, and the cat still ends by a terminate to its group
            expect(
                result.value.told.map((each) =>
                    each.startsWith('refused: nobody has proven what an interrupt'),
                ),
            ).toStrictEqual([true, true]);
            expect({ exit: result.value.exit, killed: result.value.killed }).toStrictEqual({
                exit: { signal: 'SIGTERM' },
                killed: { value: undefined },
            });
        },
    );

    test.each(systems)(
        '$name: a signal to a program whose input holds bytes it has not answered is refused',
        async (at) => {
            // Given - a cat written the input a case hands it, its copy not read back
            const result = await integration.call(async (machines) => {
                const { kernel } = await grounded(at, machines);
                const child = await started(kernel, { ...cat, session: false });
                await child.write(new TextEncoder().encode(catInput));

                // When - it is sent a terminate, then again once its copy is read
                const before = await ending(async () => await kernel.kill(child.pid, 'SIGTERM'));
                const copy = await child.output();
                const after = await kernel.kill(child.pid, 'SIGTERM');
                const exit = await child.exited;
                return { after, before, copy, exit };
            });

            // Then - the first is refused, the second sent
            expect(result.value.before).toMatch(
                /^refused: nobody has proven what a signal to a program whose input/u,
            );
            expect(new TextDecoder().decode(result.value.copy)).toBe(catInput);
            expect({ after: result.value.after, exit: result.value.exit }).toStrictEqual({
                after: { value: undefined },
                exit: { signal: 'SIGTERM' },
            });
        },
    );

    test.each(systems)(
        '$name: a program that ended before its end was read, or the group it led, is refused',
        async (at) => {
            // Given - a cat ended, its end not read
            const result = await integration.call(async (machines) => {
                const { door, kernel } = await grounded(at, machines);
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
                return { gone: 'errno' in gone ? kernel.named(gone.errno) : gone, told };
            });

            // Then - the three are refused, and once its end is read the cat is no longer there
            expect(
                result.value.told.map((each) => /ended before its end was read/u.test(each)),
            ).toStrictEqual([true, true, true]);
            expect(result.value.gone).toBe('ESRCH');
        },
    );

    test.each(systems)(
        '$name: a number no program of this process was given is refused below the highest pid of every system',
        async (at) => {
            // Given - a machine whose process started nothing
            const result = await integration.call(async (machines) => {
                const { door, kernel } = await grounded(at, machines);

                // When - a number below every system's highest pid, and one past it, are asked
                const told = [
                    await ending(async () => await kernel.kill(4321, 0)),
                    await ending(async () => await kernel.kill(-4321, 0)),
                    await ending(async () => await door.getpgid(4321)),
                ];
                const past = await door.getpgid(2_147_483_647);
                return { past: 'errno' in past ? kernel.named(past.errno) : past, told };
            });

            // Then - the first three are refused, the last names nothing
            expect(
                result.value.told.every((each) => each.startsWith('refused: nobody has proven')),
            ).toBe(true);
            expect(result.value.past).toBe('ESRCH');
        },
    );

    test.each(systems)('$name: a signal no case sends is refused', async (at) => {
        // Given - a cat in a session
        const result = await integration.call(async (machines) => {
            const { kernel } = await grounded(at, machines);
            const child = await started(kernel, { ...cat, session: true });

            // When - it is sent a hang-up, a name no kernel contract gives
            const told = await ending((): unknown =>
                Reflect.apply(kernel.kill, kernel, [child.pid, 'SIGHUP']),
            );
            await kernel.kill(child.pid, 'SIGTERM');
            const exit = await child.exited;
            return { exit, told };
        });

        // Then - it is refused, and the cat still ends by a terminate
        expect(result.value.told).toMatch(
            /^refused: nobody has proven what the signal SIGHUP answers/u,
        );
        expect(result.value.exit).toStrictEqual({ signal: 'SIGTERM' });
    });

    test.each(systems)(
        '$name: an end no emulated case proves is refused: a kill of a cat, of a group, a question to a live group, a signal past the highest pid',
        async (at) => {
            // Given - a cat in a session
            const result = await integration.call(async (machines) => {
                const { kernel } = await grounded(at, machines);
                const child = await started(kernel, { ...cat, session: true });

                // When - it is sent each form no emulated case sends
                const told = [
                    await ending(async () => await kernel.kill(child.pid, 'SIGKILL')),
                    await ending(async () => await kernel.kill(-child.pid, 'SIGKILL')),
                    await ending(async () => await kernel.kill(-child.pid, 0)),
                    await ending(async () => await kernel.kill(2_147_483_647, 0)),
                ];
                await kernel.kill(child.pid, 'SIGTERM');
                const exit = await child.exited;
                return { exit, told };
            });

            // Then - each is refused, and the cat still ends by a terminate
            expect(
                result.value.told.map((each) => each.startsWith('refused: nobody has proven')),
            ).toStrictEqual([true, true, true, true]);
            expect(result.value.exit).toStrictEqual({ signal: 'SIGTERM' });
        },
    );

    test.each(systems)(
        '$name: the group and the session of a program started outside a session, or waited for, are refused',
        async (at) => {
            // Given - a cat outside a session, and a cat in one, ended and waited for
            const result = await integration.call(async (machines) => {
                const { door, kernel } = await grounded(at, machines);
                const outside = await started(kernel, { ...cat, session: false });
                const waited = await started(kernel, { ...cat, session: true });
                await waited.end();
                await waited.output();
                await waited.exited;

                // When - the group and the session of each are asked, and the group of the one waited for is signalled
                const told = [
                    await ending(async () => await door.getpgid(outside.pid)),
                    await ending(async () => await door.getsid(outside.pid)),
                    await ending(async () => await door.getpgid(waited.pid)),
                    await ending(async () => await kernel.kill(-waited.pid, 'SIGTERM')),
                ];
                await kernel.kill(outside.pid, 'SIGTERM');
                const exit = await outside.exited;
                return { exit, told };
            });

            // Then - each is refused, and the cat outside still ends by a terminate
            expect(
                result.value.told.map((each) => each.startsWith('refused: nobody has proven')),
            ).toStrictEqual([true, true, true, true]);
            expect(result.value.exit).toStrictEqual({ signal: 'SIGTERM' });
        },
    );
});
