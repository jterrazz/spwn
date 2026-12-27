import { constants } from 'node:os';

import { realKernel, sessions } from '../../../composition.ts';
import { Sessions } from '../../../internal/application/sessions.ts';
import { ending } from '../../../internal/infrastructure/local/__tests__/__setup__/ending.ts';

// value: a number the system refuses to say.
const refused = async () => await Promise.resolve({ errno: constants.errno.EPERM });

// value: the words a read is refused with, none when it is answered.
async function refusedWith(read: () => Promise<unknown>): Promise<string> {
    try {
        await read();
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

// invariant: a terminal the system does not tell of is never read as no terminal, which would act on This Mac.
describe('unsaid', () => {
    test.each(['its terminal', 'its session'])('%s unsaid is refused', async (unsaid) => {
        // Given - a process whose input is a terminal, of which the system refuses one number
        const real = realKernel(ending);
        const own = await real.boot.fstat(0);
        const terminal = async () => await Promise.resolve(own);
        const read = sessions(
            {
                ...real,
                boot: { ...real.boot, fstat: unsaid === 'its terminal' ? refused : terminal },
                isatty: async (fd) => await Promise.resolve({ value: fd === 0 }),
            },
            async () => await Promise.resolve({ getsid: refused }),
        );

        // When - its session is read
        const told = await refusedWith(async () => await read.here());

        // Then - it is refused, never said to be in no terminal
        expect(told).toContain(`the system does not say ${unsaid}: EPERM`);
    });

    test('a terminal is told by its numbers when the start of the computer is unsaid', async () => {
        // Given - a process whose input is a terminal, on a computer that does not say its start
        const real = realKernel(ending);
        const own = await real.boot.fstat(0);
        const read = new Sessions(
            {
                ...real,
                boot: { ...real.boot, fstat: async () => await Promise.resolve(own) },
                isatty: async (fd) => await Promise.resolve({ value: fd === 0 }),
            },
            async () =>
                await Promise.resolve({ getsid: async () => await Promise.resolve({ value: 41 }) }),
            async () => await Promise.reject(new Error('no start')),
        );

        // When - its session is read, and its numbers alone
        const told = await refusedWith(async () => await read.here());
        const numbers = await read.numbers();

        // Then - the session is refused, and the numbers are said
        expect([told, numbers?.id]).toStrictEqual(['no start', 41]);
    });
});
