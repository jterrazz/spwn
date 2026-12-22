import { readFileSync } from 'node:fs';
import { constants } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { realKernel, sessions } from '../../../composition.ts';
import { kernelDoor } from '../../../internal/infrastructure/local/__tests__/__setup__/door.ts';
import { ending } from '../../../internal/infrastructure/local/__tests__/__setup__/ending.ts';
import {
    onGuest,
    settled,
} from '../../../internal/infrastructure/local/__tests__/__setup__/guest.ts';
import { temporaryFolder } from '../../../internal/infrastructure/local/__tests__/__setup__/temporary.ts';
import { Places } from '../../__setup__/installed.ts';

const fixture = fileURLToPath(new URL('__fixtures__/here.ts', import.meta.url));
const places = new Places(temporaryFolder);

afterEach(settled);

afterAll(() => {
    places.end();
});

// value: a process id past the most Linux ever gives, so no process leads it.
const neverLed = 2 ** 30;

// value: a proof of a terminal Linux's `script` opens for it, as the Go's proof opened one by hand on Linux alone.
const onLinux = process.platform === 'linux' ? onGuest : describe.skip;

onLinux('sessions at a terminal', () => {
    test('testASessionIsReadFromTheTerminalOfAStream', async () => {
        // Given - a program whose input and errors are no terminal, and the same program whose errors are a terminal
        const at = places.place();
        const [plain, termed] = [join(at, 'plain'), join(at, 'termed')];
        await Bun.spawn([process.execPath, fixture, plain], {
            stderr: Bun.file(join(at, 'errors')),
            stdin: 'ignore',
            stdout: 'ignore',
        }).exited;
        const run = `exec '${process.execPath}' '${fixture}' '${termed}' </dev/null`;
        await Bun.spawn(['script', '-qec', run, '/dev/null'], {
            stderr: 'ignore',
            stdin: 'ignore',
            stdout: 'ignore',
        }).exited;

        // When - each says the session it found, and the one the system says
        const [none = '', noneSaid = ''] = readFileSync(plain, 'utf8').split('\n');
        const [one = '', oneSaid = ''] = readFileSync(termed, 'utf8').split('\n');

        // Then - the first is in none, the second in its own, on the terminal's device
        expect([none, noneSaid === 'null']).toStrictEqual(['null', false]);
        expect([one, one === 'null']).toStrictEqual([oneSaid, false]);
    });
});

// value: the words a read is refused with, none when it is answered.
async function refusedWith(read: () => Promise<unknown>): Promise<string> {
    try {
        await read();
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

describe('sessions the system does not say', () => {
    test.each(['its terminal', 'its session'])('%s unsaid is refused', async (unsaid) => {
        // Given - a process whose input is a terminal, of which the system refuses one number
        const real = realKernel(ending);
        const refused = async () => await Promise.resolve({ errno: constants.errno.EPERM });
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

onGuest('sessions', () => {
    test('testASessionRunsWhileItsLeaderDoes', async () => {
        // Given - the sessions of this computer
        const kernel = realKernel(ending);
        const { door, state } = await kernelDoor(kernel, temporaryFolder);
        places.adopt(state);
        const read = sessions(kernel, async () => await Promise.resolve(door));

        // When - this process's own id, one no process leads, and none are asked
        const told = [
            await read.alive(process.pid),
            await read.alive(neverLed),
            await read.alive(0),
        ];

        // Then - only the first runs
        expect(told).toStrictEqual([true, false, false]);
    });

    test('the start of the computer is one word, the same however often and by whom it is read', async () => {
        // Given - the sessions of this computer, read by two that share nothing
        const kernel = realKernel(ending);
        const { door, state } = await kernelDoor(kernel, temporaryFolder);
        places.adopt(state);
        const read = () => sessions(kernel, async () => await Promise.resolve(door));
        const first = read();

        // When - each reads it, the first twice
        const told = [await first.booted(), await first.booted(), await read().booted()];

        // Then - all say one word of 32 digits
        expect(told[0]).toMatch(/^[\da-f]{32}$/u);
        expect(new Set(told).size).toBe(1);
    });
});
