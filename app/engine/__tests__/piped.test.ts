import type { Dialled } from '@spwn/core/kernel/command/lines';
import { toldLine } from '@spwn/core/kernel/command/wire';
import { background } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { badName, noMachine } from '@spwn/core/machine/machine/contract/modes';

import { closed, unreached } from '../modes.ts';
import { pipe } from '../piped.ts';
import type { Piping } from '../piped.ts';

// value: what one pipe did: the lines it sent the engine, the addresses it carried a session to, what it refused.
type Seen = { asked: string[]; carried: string[]; refused: string };

// value: an engine of this user that answers each connection with the one line handed, and keeps what it was asked.
function answering(line: string, seen: Seen, open = true): Piping {
    return {
        answers: async () => await Promise.resolve(open),
        carry: async (_context: Context, address: string) => {
            seen.carried.push(address);
            await Promise.resolve();
        },
        dial: async (): Promise<Dialled> => {
            let told = false;
            return await Promise.resolve({
                close: () => undefined,
                read: async () => {
                    if (told) {
                        return undefined;
                    }
                    told = true;
                    return await Promise.resolve(new TextEncoder().encode(`${line}\n`));
                },
                write: (bytes: Uint8Array) => {
                    seen.asked.push(new TextDecoder().decode(bytes));
                },
            });
        },
        err: (text: string) => {
            seen.refused += text;
        },
    };
}

function seen(): Seen {
    return { asked: [], carried: [], refused: '' };
}

const dev = toldLine({
    answer: { address: '192.168.64.7', config: '/state/ssh/config', machine: 'dev' },
    kind: 'answer',
});

describe('piped', () => {
    test('internal pipe asks the engine where the machine runs by machines.ssh, then carries the session to its address', async () => {
        // Given - an engine that answers dev at its address
        const saw = seen();

        // When - the pipe of dev is run
        const exit = await pipe(background(), 'dev', answering(dev, saw));

        // Then - one call asked, machines.ssh of dev, the session carried to its address, nothing refused
        expect([exit, saw.asked.length, saw.carried, saw.refused]).toStrictEqual([
            0,
            1,
            ['192.168.64.7'],
            '',
        ]);
        expect(saw.asked[0]).toContain('"call":"machines.ssh"');
        expect(saw.asked[0]).toContain('"machine":"dev"');
    });

    test.each([['-oProxyCommand=touch'], ['--help'], ['Dev'], ['This Mac'], ['']])(
        'a name that is no machine name, %j, is refused before the engine is asked',
        async (name) => {
            // Given - an engine that would answer
            const saw = seen();

            // When - the pipe of that name is run
            const exit = await pipe(background(), name, answering(dev, saw));

            // Then - a refusal of the name, said with its repair, exit 2, nothing asked nor carried
            expect([exit, saw.asked, saw.carried]).toStrictEqual([2, [], []]);
            expect(saw.refused.startsWith(badName.when)).toBe(true);
            expect(saw.refused.endsWith(`  repair: ${badName.repair}\n`)).toBe(true);
        },
    );

    test('with no engine of this user answering, the pipe says Spwn is not open, and carries nothing', async () => {
        // Given - no engine answering on the socket
        const saw = seen();

        // When - the pipe of dev is run
        const exit = await pipe(background(), 'dev', answering(dev, saw, false));

        // Then - closed, said with its repair, exit 1, nothing asked nor carried
        expect([exit, saw.asked, saw.carried, saw.refused]).toStrictEqual([
            1,
            [],
            [],
            `${closed.when}\n  repair: ${closed.repair}\n`,
        ]);
    });

    test("the engine's refusal of the machine is told before the first byte, and nothing is carried", async () => {
        // Given - an engine that knows no machine dev
        const saw = seen();
        const refusing = toldLine({ failure: noMachine.of('dev'), kind: 'failure' });

        // When - the pipe of dev is run
        const exit = await pipe(background(), 'dev', answering(refusing, saw));

        // Then - its refusal told, exit 2, nothing carried
        expect([exit, saw.carried, saw.refused]).toStrictEqual([
            2,
            [],
            `${noMachine.when}: dev\n  repair: ${noMachine.repair}\n`,
        ]);
    });

    test("a machine whose port 22 cannot be reached is told with its address, exit 1", async () => {
        // Given - an engine that answers dev, and a carry that cannot reach it
        const saw = seen();
        const piping: Piping = {
            ...answering(dev, saw),
            carry: async () => {
                await Promise.reject(new Error('connect ECONNREFUSED 192.168.64.7:22'));
            },
        };

        // When - the pipe of dev is run
        const exit = await pipe(background(), 'dev', piping);

        // Then - unreached, its address and the cause said, exit 1
        expect([exit, saw.refused]).toStrictEqual([
            1,
            `${unreached.when}: dev at 192.168.64.7: connect ECONNREFUSED 192.168.64.7:22\n  repair: ${unreached.repair}\n`,
        ]);
    });
});
