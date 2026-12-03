import { integration } from '../kernel.specification.ts';
import { ending, grounded, owner, systems } from './__setup__/grounded.ts';
import { cat, started } from './__setup__/started.ts';

// invariant: the processes of a machine the kernel runs as are each numbered once, and no case proves what one of them
// answers of another, which the real kernel answers as alive: a second process asking the default number is refused,
// as is any number already given, and a signal or a question to another process of the machine, or to a program
// another one started, is refused, never answered as gone.
describe('pids', () => {
    test.each(systems)(
        '$name: a second process asking a number already given is refused',
        async (at) => {
            // Given - a machine whose first process took the default number, and one that took 5000
            const result = await integration.call(async (machines) => {
                const { machine } = await grounded(at, machines);
                machine.process({ ...owner, pid: 5000 });

                // When - a second process asks the default number, and a third 5000
                return [
                    await ending(() => machine.process(owner)),
                    await ending(() => machine.process({ ...owner, pid: 5000 })),
                ];
            });
            const told = result.value;

            // Then - each is refused
            expect(
                told.map((each) => /^refused: .* a second process numbered/u.exec(each)?.[0]),
            ).toStrictEqual([
                'refused: nobody has proven what a second process numbered',
                'refused: nobody has proven what a second process numbered',
            ]);
            expect(
                told.map((each) => /numbered (?<pid>\d+)/u.exec(each)?.groups?.pid),
            ).toStrictEqual(['4242', '5000']);
        },
    );

    test.each(systems)(
        '$name: another process of the machine, and a program it started, are refused, never answered as gone',
        async (at) => {
            // Given - a second process of the machine, which started a cat
            const result = await integration.call(async (machines) => {
                const { door, kernel, machine } = await grounded(at, machines);
                const other = machine.process({ ...owner, pid: 5000 });
                const child = await started(other, { ...cat, session: true });

                // When - the first process signals and asks the second, and the cat the second started
                const told = [
                    await ending(async () => await kernel.kill(5000, 0)),
                    await ending(async () => await kernel.kill(-5000, 0)),
                    await ending(async () => await door.getpgid(5000)),
                    await ending(async () => await door.getsid(5000)),
                    await ending(async () => await kernel.kill(child.pid, 0)),
                ];
                await other.kill(child.pid, 'SIGTERM');
                await child.exited;
                return told;
            });

            // Then - each is refused
            expect(
                result.value.every((each) => each.startsWith('refused: nobody has proven')),
            ).toBe(true);
        },
    );
});
