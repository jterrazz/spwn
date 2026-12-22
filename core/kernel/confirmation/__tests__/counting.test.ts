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
        const [context, waits] = counting(background());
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
            '',
            '',
            'dev had answered 1 command, and not `apt-get` yet',
            '',
        ]);
        expect(answer).toBe('done');
    });
});
