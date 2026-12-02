import { settled } from '@spwn/emulate';

import { ending, grounded, owner, systems } from './__setup__/grounded.ts';
import { cat, pair, started } from './__setup__/started.ts';

const flood = "#!/bin/sh\nwhile :; do printf 'spwn '; done\nexit 0\n";

// invariant: a signal is answered only where a kernel case proves what it does on both kernels: an interrupt is
// refused, to a group since the real shell leaves its background sleeps deaf to it, and alone since no case sends one;
// a terminate reaches alone only the program a case signals so; a signal to a program whose input holds bytes it may not have answered is
// refused, since the real program may or may not have copied them before it ends; and a program that ended before its
// end was read, or a group one of which did, is refused, since the real runtime reaps it when it gets to it.
describe('signals', () => {
    afterEach(settled);

    test.each(systems)(
        '$name: an interrupt to a group is refused, and its members are left as they were',
        async (at) => {
            // Given - a pair of sleeps in a session, its word heard
            const { kernel } = await grounded(at);
            const child = await started(kernel, { ...pair, session: true });
            await child.output();

            // When - its group is sent an interrupt
            const told = await ending(async () => await kernel.kill(-child.pid, 'SIGINT'));

            // Then - it is refused, and the group still ends whole by a kill
            expect(told).toMatch(
                /^refused: nobody has proven what an interrupt to a group answers/u,
            );
            await expect(kernel.kill(-child.pid, 'SIGKILL')).resolves.toStrictEqual({
                value: undefined,
            });
            await expect(child.exited).resolves.toStrictEqual({ signal: 'SIGKILL' });
        },
    );

    test.each(systems)(
        '$name: a terminate or an interrupt to a program no case signals so is refused',
        async (at) => {
            // Given - a script that says for ever, laid and started in a session, and the pair of sleeps
            const { kernel, machine } = await grounded(at);
            machine.lay(`${at.root}-s`, { floods: { file: flood, mode: 0o755 } }, owner);
            const floods = await started(kernel, {
                ...cat,
                program: `${at.root}-s/floods`,
                session: true,
            });
            const sleeps = await started(kernel, { ...pair, session: true });
            await sleeps.output();

            // When - the script is sent a terminate alone, and the pair's leader an interrupt alone
            const told = [
                await ending(async () => await kernel.kill(floods.pid, 'SIGTERM')),
                await ending(async () => await kernel.kill(sleeps.pid, 'SIGINT')),
            ];

            // Then - each is refused
            expect(told).toStrictEqual([
                expect.stringMatching(
                    /^refused: nobody has proven what a SIGTERM to .*floods answers/u,
                ),
                expect.stringMatching(
                    /^refused: nobody has proven what an interrupt to a program named alone/u,
                ),
            ]);
            await kernel.kill(-floods.pid, 'SIGKILL');
            await kernel.kill(-sleeps.pid, 'SIGKILL');
            await Promise.all([floods.exited, sleeps.exited]);
        },
    );

    test.each(systems)(
        '$name: a signal to a program whose input holds bytes it has not answered is refused',
        async (at) => {
            // Given - a cat written a word, its copy not read back
            const { kernel } = await grounded(at);
            const child = await started(kernel, { ...cat, session: true });
            await child.write(new TextEncoder().encode('x'));

            // When - it is sent a terminate, then again once its copy is read
            const before = await ending(async () => await kernel.kill(child.pid, 'SIGTERM'));
            const copy = await child.output();
            const after = await kernel.kill(child.pid, 'SIGTERM');

            // Then - the first is refused, the second sent
            expect(before).toMatch(
                /^refused: nobody has proven what a signal to a program whose input/u,
            );
            expect(new TextDecoder().decode(copy)).toBe('x');
            expect(after).toStrictEqual({ value: undefined });
            await expect(child.exited).resolves.toStrictEqual({ signal: 'SIGTERM' });
        },
    );

    test.each(systems)(
        '$name: a program that ended before its end was read, or a group one of which did, is refused',
        async (at) => {
            // Given - a cat whose input ended and whose output came to its end, its end not read; and the pair of
            // sleeps killed whole and waited for, its background sleep no child of this process
            const { door, kernel } = await grounded(at);
            const child = await started(kernel, { ...cat, session: true });
            await child.end();
            await child.output();
            const sleeps = await started(kernel, { ...pair, session: true });
            await sleeps.output();
            await kernel.kill(-sleeps.pid, 'SIGKILL');
            await sleeps.exited;

            // When - the cat is asked whether it is there and its group, before and after its end is read; the
            // pair's group is asked whether it is there
            const told = [
                await ending(async () => await kernel.kill(child.pid, 0)),
                await ending(async () => await door.getpgid(child.pid)),
                await ending(async () => await kernel.kill(-sleeps.pid, 0)),
            ];
            await child.exited;
            const gone = await kernel.kill(child.pid, 0);

            // Then - the three are refused, and once its end is read the cat is no longer there
            expect(told).toStrictEqual([
                expect.stringMatching(/ended before its end was read/u),
                expect.stringMatching(/ended before its end was read/u),
                expect.stringMatching(/ended before its end was read/u),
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
        const told = await ending(
            async () => await Reflect.apply(kernel.kill, kernel, [child.pid, 'SIGHUP']),
        );

        // Then - it is refused, and the cat still ends by a kill
        expect(told).toMatch(/^refused: nobody has proven what the signal SIGHUP answers/u);
        await kernel.kill(child.pid, 'SIGKILL');
        await expect(child.exited).resolves.toStrictEqual({ signal: 'SIGKILL' });
    });
});
