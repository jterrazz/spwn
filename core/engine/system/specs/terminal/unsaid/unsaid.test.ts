import { constants } from 'node:os';

import { realKernel, sessions } from '../../../composition.ts';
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
});
