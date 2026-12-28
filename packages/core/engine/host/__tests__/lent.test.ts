import type { Machine } from '../../../extension/machine.ts';
import { background } from '../../../kernel/confirmation/context.ts';
import { probe } from '../../specs/extensiontest/__setup__/probe.ts';
import { lent } from '../host.ts';

// value: a machine that writes down each program it is asked to run, and whose guest runs on a Mac that does too; what
// `holding` waits for holds each run until then.
function machine(ran: string[], holding: Promise<void> = Promise.resolve()): Machine {
    const { machine: near } = probe();
    const running =
        (at: string): Machine['run'] =>
        async (_context, ...argv) => {
            ran.push(`${at}: ${argv.join(' ')}`);
            await holding;
            return { exit: 0, output: '' };
        };
    const mac = { ...near, name: () => 'This Mac', run: running('This Mac') };
    return {
        ...near,
        mac: async () => await Promise.resolve(mac),
        name: () => 'dev',
        root: async () =>
            await Promise.resolve({
                end: async () => {
                    await Promise.resolve();
                },
                run: async () => {
                    await Promise.resolve();
                },
            }),
        run: running('dev'),
    };
}

// value: the words a reach was refused in, none when it answered.
async function refusal(reach: () => Promise<unknown>): Promise<string> {
    try {
        await reach();
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

const ended = 'extension.not-granted: poller: ';

describe('lent', () => {
    test('a loop a handler starts and does not wait for is refused at its second turn', async () => {
        // Given - a handler that starts `while (true)` and returns, each turn held until the first ended
        const ran: string[] = [];
        const first = Promise.withResolvers<undefined>();
        let loop = Promise.resolve('');

        // When - it is handed a machine, answers, and then the program of the first turn ends
        await lent('poller', machine(ran, first.promise), async (own) => {
            loop = refusal(async () => {
                for (;;) {
                    await own.run(background(), 'sleep', '30');
                }
            });
            await Promise.resolve();
        });
        first.resolve(undefined);

        // Then - the program already begun went on to its end, and the loop was refused the next by its reason
        await expect(loop).resolves.toContain(ended);
        expect(ran).toStrictEqual(['dev: sleep 30']);
    });

    test('a handle kept past its handler reaches nothing more, nor does the Mac asked of it, whatever it is asked', async () => {
        // Given - a handler that keeps its handle and the Mac it asked of it, and fails
        const ran: string[] = [];
        const kept: Machine[] = [];
        const failed = await refusal(async () => {
            await lent('poller', machine(ran), async (own) => {
                const mac = await own.mac?.(background());
                kept.push(own, ...(mac === undefined ? [] : [mac]));
                throw new Error('the handler failed');
            });
        });

        // When - each is asked for a program, a file, an address and the Mac
        const said = await Promise.all(
            kept.flatMap((one) => [
                refusal(async () => await one.run(background(), 'gh', 'api')),
                refusal(async () => await one.read(background(), 'app', 'state')),
                refusal(async () => await one.address(background(), 'dev')),
            ]),
        );
        const again = await refusal(async () => await kept[0]?.mac?.(background()));

        // Then - the handler's own failure passed through, and every reach after it is refused
        expect([failed, kept.length, ran]).toStrictEqual(['the handler failed', 2, []]);
        expect([...said, again].every((one) => one.includes(ended))).toBe(true);
    });

    test('whether a machine is stopped is answered to a handler, and refused once it ended', async () => {
        // Given - a machine that is stopped, and a handler that asks it and keeps its handle
        const kept: Machine[] = [];
        const still = { ...machine([]), stopped: async () => await Promise.resolve(true) };
        const during = await lent('poller', still, async (own) => {
            kept.push(own);
            return await own.stopped?.(background());
        });

        // When - it is asked again after the handler
        const after = await refusal(async () => await kept[0]?.stopped?.(background()));

        // Then - it was answered then, and reads nothing more of the machine now
        expect(during).toBe(true);
        expect(after).toContain(ended);
    });

    test('the Mac of a guest is one machine for the time of a handler', async () => {
        // Given - a handler that asks for the Mac twice
        const ran: string[] = [];

        // When - it compares the two
        const same = await lent('poller', machine(ran), async (own) => {
            const first = await own.mac?.(background());
            const second = await own.mac?.(background());
            return first === second;
        });

        // Then - they are the same handle
        expect(same).toBe(true);
    });

    test('what an extension took outside Spwn can be taken back once its handler ended', async () => {
        // Given - a handle kept past its handler
        const kept: Machine[] = [];
        await lent('poller', machine([]), async (own) => {
            kept.push(own);
            await Promise.resolve();
        });

        // When - its plan as root is ended, and its history written and read
        const [own] = kept;
        const rooted = await own?.root(background(), 'plan');
        await rooted?.end(background());
        await own?.remember(background(), 'notes', '{}');

        // Then - nothing refused it
        await expect(own?.history(background(), 'notes')).resolves.toStrictEqual([]);
    });
});
