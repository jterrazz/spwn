import type { Held } from '@spwn/core/engine/system/contract';
import { existsSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import {
    answered,
    endedWithin,
    entry,
    fleetOpened,
    startedIn,
    stateOf,
} from './__setup__/entry.ts';
import { heldAt } from './__setup__/ground.ts';

const homes: string[] = [];

afterAll(() => {
    for (const home of homes) {
        rmSync(home, { force: true, recursive: true });
    }
});

// invariant: a home of the proof's own under `/tmp` resolved, so the engine's socket path stays under 104 bytes.
function homed(): string {
    const home = realpathSync(mkdtempSync('/tmp/l'));
    homes.push(home);
    return home;
}

// value: the pid the engine wrote in its lock, the one that holds the socket.
function pidOf(home: string): number {
    const lock = join(stateOf(home), 'engine.lock');
    return Number(readFileSync(lock, 'utf8').trim());
}

function alive(pid: number): boolean {
    try {
        process.kill(pid, 0);
        return true;
    } catch {
        return false;
    }
}

// value: whether, within two seconds, the process of that pid is gone, its socket removed and its lock free; a process
// that outlived them is killed with SIGKILL, so a red proof leaves no engine behind.
async function gone(folder: Held, pid: number): Promise<boolean> {
    for (let tries = 0; tries < 40; tries += 1) {
        const lock = alive(pid) ? undefined : await folder.lock('engine.lock');
        if (lock !== undefined && 'release' in lock) {
            await lock.release();
            if ((await folder.stat('engine.sock')) === undefined) {
                return true;
            }
        }
        await Bun.sleep(50);
    }
    if (alive(pid)) {
        process.kill(pid, 'SIGKILL');
    }
    return false;
}

// value: the pid the holder of the pipe wrote in the home, once it wrote it whole, read again for up to ten seconds.
async function holderIn(home: string): Promise<number | undefined> {
    const path = join(home, 'holder');
    for (let tries = 0; tries < 200; tries += 1) {
        const said = existsSync(path) ? readFileSync(path, 'utf8') : '';
        if (/^\d+\n$/u.test(said)) {
            return Number(said.trim());
        }
        await Bun.sleep(50);
    }
    return undefined;
}

// value: an engine ended well: it answered first, the pid of its lock its own, gone within two seconds with its
// socket and lock let go, ended with 0, its folder of state holding no socket, and its log's last line `closed`.
const endedWell = [0, true, true, 0, ['door', 'engine.lock', 'logs', 'memory.db', 'ssh'], 'closed'];

// value: how the engine's entry ends once it is sent the signal, its stdin still held.
async function endsOn(signal: 'SIGINT' | 'SIGTERM'): Promise<unknown> {
    const home = homed();
    const opened = startedIn(home, home);
    const said = await answered(home);
    await fleetOpened(home);
    const pid = pidOf(home);
    const folder = await heldAt(home, stateOf(home));
    process.kill(pid, signal);
    const left = await gone(folder, pid);
    const ended = await endedWithin(opened);
    await folder.close();
    const log = readFileSync(join(stateOf(home), 'logs', 'engine.log'), 'utf8');
    return [
        said.exit,
        pid === opened.pid,
        left,
        ended,
        readdirSync(stateOf(home)).toSorted(),
        log.trimEnd().split('\n').at(-1)?.split('\t').at(-1),
    ];
}

describe('holding', () => {
    test('testTheEngineEndsOnTerm: an engine sent SIGTERM ends well at once, its socket and its lock let go', async () => {
        // Given - the engine's entry started in a home, its stdin held, answering; When - it is sent SIGTERM
        const ended = await endsOn('SIGTERM');

        // Then - gone within two seconds, its socket and lock let go, ended with 0, its log closed as by its stream
        expect(ended).toStrictEqual(endedWell);
    }, 20_000);

    test('an engine sent SIGINT ends well at once, its socket and its lock let go, as on SIGTERM', async () => {
        // Given - the engine's entry started in a home, its stdin held, answering; When - it is sent SIGINT
        const ended = await endsOn('SIGINT');

        // Then - it ends as on SIGTERM
        expect(ended).toStrictEqual(endedWell);
    }, 20_000);

    test('testTheEngineDiesWithItsParent: the holder of its stdin killed with no word, the engine is gone within two seconds and ends well', async () => {
        // Given - a shell that holds the write end of the engine's stdin and says its pid, and the engine reading it
        const home = homed();
        const pipeline = Bun.spawn(
            [
                '/bin/sh',
                '-c',
                `/bin/sh -c 'echo $$ > "$HOME/holder"; exec /bin/sleep 30' | exec "$0" "$1"`,
                process.execPath,
                entry,
            ],
            { env: { HOME: home }, stderr: 'pipe', stdin: 'ignore', stdout: 'ignore' },
        );
        const said = await answered(home);
        const pid = pidOf(home);
        const folder = await heldAt(home, stateOf(home));
        const holder = await holderIn(home);

        // When - the holder of the pipe is killed with SIGKILL
        if (holder !== undefined) {
            process.kill(holder, 'SIGKILL');
        }
        const left = await gone(folder, pid);
        const ended = await endedWithin(pipeline);
        await folder.close();

        // Then - the engine is gone within two seconds, its socket removed and its lock free, and it ended with 0
        expect([said.exit, holder === undefined, left, ended]).toStrictEqual([0, false, true, 0]);
    }, 20_000);
});
