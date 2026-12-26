import { background } from '../context.ts';
import { counted, counting } from '../counting.ts';

describe('counting', () => {
    // invariant: a read cut at its bound names the machine it waited for and the program it had not answered, never the
    // program's words, which may hold what is the owner's.
    test('a call says the machine it waits for, how much it answered and the program it has not, never its words', async () => {
        // Given - a machine that answers all but one command
        const letGo = Promise.withResolvers<string>();
        const machines = counted({
            run: async (_context: unknown, _machine: string, command: readonly string[]) =>
                await (command[0] === '/usr/bin/apt-get' ? letGo.promise : Promise.resolve('')),
        });
        const [context, late] = counting(background());
        const waits = (): string => late('images.list', 30_000);
        const said = [waits()];

        // When - it answers one command, then is asked the other, then answers it
        await machines.run(context, 'dev', ['uname', '-s']);
        said.push(waits());
        const running = machines.run(context, 'dev', ['/usr/bin/apt-get', 'secret']);
        said.push(waits());
        letGo.resolve('done');
        const answer = await running;
        said.push(waits());

        // Then - it says so only while it waits, and the answer is the command's own
        expect(said).toStrictEqual([
            'images.list took more than 30 seconds',
            'images.list took more than 30 seconds',
            'dev answered only 1 command within 30 seconds, and was still running `apt-get`',
            'images.list took more than 30 seconds',
        ]);
        expect(answer).toBe('done');
    });

    test('a machine that answers nothing is said so, and a shell is never named', async () => {
        // Given - a machine that answers no command, asked by a shell
        const machines = counted({
            run: async (_context: unknown, _machine: string, _command: readonly string[]) =>
                await Promise.withResolvers<string>().promise,
        });
        const [context, late] = counting(background());

        // When - its call is cut
        void machines.run(context, 'dev', ['/bin/sh', '-c', 'secret']);

        // Then - the machine and the time alone
        expect(late('machinefile.list', 29_000)).toBe('dev did not answer within 29 seconds');
    });
});
