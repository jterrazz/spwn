import type { Command, Runner } from '../../../../contract/local.ts';
import { booted } from '../booted.ts';
import { realKernel } from '../kernel.ts';
import { ending } from './__setup__/ending.ts';

const real = realKernel(ending);

// value: the kernel of a Mac, which has no file that says the start.
const noProc = {
    boot: {
        ...real.boot,
        openFile: async () => await real.boot.openFile('/no-such-file-of-a-start'),
    },
    named: real.named,
};

// value: a Mac whose `sysctl` says the words given, and what it was asked.
function macSaying(output: string): { readonly asked: Command[]; readonly programs: Runner } {
    const asked: Command[] = [];
    return {
        asked,
        programs: {
            run: async (_context, command) => {
                asked.push(command);
                return await Promise.resolve({ errors: '', exit: 0, output });
            },
        },
    };
}

describe('booted', () => {
    test('a Mac says its start by the word the system draws at each one', async () => {
        // Given - a Mac that says its start
        const mac = macSaying('0F1E2D3C-4B5A-6978-8796-A5B4C3D2E1F0\n');

        // When - it is read
        const start = await booted(noProc, mac.programs);

        // Then - it is that word, asked of the system's own program
        expect(start).toBe('0f1e2d3c4b5a69788796a5b4c3d2e1f0');
        expect(mac.asked).toStrictEqual([
            { args: ['-n', 'kern.bootsessionuuid'], program: '/usr/sbin/sysctl' },
        ]);
    });

    test.each(['', '\n', 'unknown oid', '0F1E2D3C-4B5A-6978-8796'])(
        'a system that says %j says no start, and is refused',
        async (output) => {
            // Given - a Mac that says no start
            const { programs } = macSaying(output);

            // When - its start is asked
            const told = await booted(noProc, programs).catch(String);

            // Then - it is refused, never read as one
            expect(told).toContain('did not say which start');
        },
    );
});
