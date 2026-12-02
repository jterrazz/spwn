import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { realKernel, sessions } from '../../../composition.ts';
import { kernelDoor } from '../../../internal/infrastructure/local/__tests__/__setup__/door.ts';
import { onGuest } from '../../../internal/infrastructure/local/__tests__/__setup__/guest.ts';
import { ending } from '../../../internal/infrastructure/local/__tests__/__setup__/ending.ts';

const fixture = join(import.meta.dir, '__fixtures__', 'here.ts');
const made: string[] = [];

afterEach(() => {
    for (const at of made.splice(0)) {
        rmSync(at, { force: true, recursive: true });
    }
});

function place(): string {
    const at = realpathSync(mkdtempSync(join(tmpdir(), 'spwn-sessions-')));
    made.push(at);
    return at;
}

// value: a process id past the most Linux ever gives, so no process leads it.
const neverLed = 2 ** 30;

type Here = {
    readonly device: string;
    readonly found: { readonly device: string; readonly id: number } | null;
    readonly id: number;
};

// value: a proof of a terminal Linux's `script` opens for it, as the Go's proof opened one by hand on Linux alone.
const onLinux = process.platform === 'linux' ? onGuest : describe.skip;

onLinux('sessions at a terminal', () => {
    test('testASessionIsReadFromTheTerminalOfAStream', async () => {
        // Given - a program whose input and errors are no terminal, and the same program whose errors are a terminal
        const at = place();
        const [plain, termed] = [join(at, 'plain'), join(at, 'termed')];
        await Bun.spawn([process.execPath, fixture, plain], {
            stderr: Bun.file(join(at, 'errors')),
            stdin: 'ignore',
            stdout: 'ignore',
        }).exited;
        await Bun.spawn(['script', '-qec', `exec '${process.execPath}' '${fixture}' '${termed}' </dev/null`, '/dev/null'], {
            stderr: 'ignore',
            stdin: 'ignore',
            stdout: 'ignore',
        }).exited;

        // When - each says the session it found
        const [none, one] = [plain, termed].map((file) => JSON.parse(readFileSync(file, 'utf8')) as Here);

        // Then - the first is in none, the second in its own, on the terminal's device
        expect(none?.found).toBeNull();
        expect(one?.found).toStrictEqual({ device: one?.device, id: one?.id });
    });
});

onGuest('sessions', () => {
    test('testASessionRunsWhileItsLeaderDoes', async () => {
        // Given - the sessions of this computer
        const kernel = realKernel(ending);
        const { door, state } = await kernelDoor(kernel);
        made.push(state);
        const read = sessions(kernel, door);

        // When - this process's own id, one no process leads, and none are asked
        const told = [await read.alive(process.pid), await read.alive(neverLed), await read.alive(0)];

        // Then - only the first runs
        expect(told).toStrictEqual([true, false, false]);
    });
});
