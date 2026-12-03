import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { endedWithin } from '../../../__tests__/__setup__/entry.ts';
import {
    alive,
    answers,
    cleaned,
    elsewhere,
    held,
    inventory,
    leftBehind,
    listening,
    moved,
    opened,
    pidOf,
    placed,
    refusedIn,
    unplaced,
} from '../__setup__/program.ts';

afterAll(cleaned);

function fileAt(socket: string): void {
    writeFileSync(socket, 'mine\n', { mode: 0o600 });
}

function folderAt(socket: string): void {
    mkdirSync(socket, { mode: 0o700 });
    writeFileSync(join(socket, 'mine'), 'mine\n', { mode: 0o600 });
}

describe('socket', () => {
    test('testTheEngineEndsWithItsStdin: the parent closes the pipe, and the engine is gone within two seconds, cleanly, its socket removed and its place free', async () => {
        // Given - an engine opened in a home, its stdin held, then let go
        const p = placed();
        const engine = opened(p.home);
        const pid = await pidOf(p.home);
        await engine.stdin.end();
        const ended = await endedWithin(engine);
        const left = [alive(engine.pid), existsSync(p.socket)];
        const again = opened(p.home);
        const pidAgain = await pidOf(p.home);
        await again.stdin.end();

        // Then - it ended well, gone with its socket, and another engine takes its place at once
        expect([pid, ended, left, pidAgain, await endedWithin(again)]).toStrictEqual([
            engine.pid,
            0,
            [false, false],
            again.pid,
            0,
        ]);
    }, 20_000);

    test('testASecondEngineIsRefusedTheSocket: a second engine on the same place names the pid that holds the socket and exits as refused, and the first keeps its socket and answers', async () => {
        // Given - an engine that answers in a home, then a second started there
        const p = placed();
        const first = opened(p.home);
        const pid = await pidOf(p.home);
        const before = statSync(p.socket).ino;
        const second = refusedIn(p.home);
        const still = [statSync(p.socket).ino, await answers(p.socket)];
        await first.stdin.end();

        // Then - the second is refused by the first's pid, and the first's socket is the same file, still answering
        expect([second, still, await endedWithin(first)]).toStrictEqual([
            { exit: 2, stderr: held(`${p.socket}: pid ${String(pid)}`), stdout: '' },
            [before, true],
            0,
        ]);
    }, 20_000);

    test('testASocketThatAnswersIsNeverTaken: a socket another program answers on at the place refuses the engine, which leaves it the same file still answering, and writes no pid in its lock', async () => {
        // Given - a socket another program answers on, at the engine's place, and no engine holding the lock
        const p = placed();
        const answering = listening(p.socket);
        const before = inventory(p.home);
        const run = refusedIn(p.home);
        const lock = statSync(p.lock, { throwIfNoEntry: false });

        // Then - refused with no pid, the socket the same and answering, nothing moved but an empty lock left
        expect([
            run,
            statSync(p.socket).ino,
            await answers(p.socket),
            moved(before, inventory(p.home), leftBehind),
            lock === undefined || lock.size === 0,
        ]).toStrictEqual([
            { exit: 2, stderr: held(p.socket), stdout: '' },
            answering,
            true,
            [],
            true,
        ]);
    });

    test.each([
        ['a file', fileAt],
        ['a folder', folderAt],
    ] as const)(
        'testWhatIsNoSocketIsLeft: %s at the socket place refuses the engine, which leaves it as it was',
        (_what, lay) => {
            // Given - the folder of the state made, and what is no socket laid at the socket's place
            const p = placed();
            mkdirSync(p.state, { mode: 0o700, recursive: true });
            lay(p.socket);
            const before = inventory(p.home);
            const run = refusedIn(p.home);
            const lock = statSync(p.lock, { throwIfNoEntry: false });

            // Then - unplaced, naming what stands there, and the home as it was but an empty lock left
            expect([
                run,
                moved(before, inventory(p.home), leftBehind),
                lock === undefined || lock.size === 0,
            ]).toStrictEqual([
                { exit: 1, stderr: unplaced(`: ${p.socket}: not a socket`), stdout: '' },
                [],
                true,
            ]);
        },
    );

    test('testNoPlaceComesFromOutside: a variable that once named its socket and the root of state the system may name are ignored, and the engine opens under the home, writing nothing where they lead', async () => {
        // Given - a folder elsewhere in the home, named by both variables, and an engine opened with them
        const p = placed();
        const theirs = elsewhere(p.home, 'theirs');
        mkdirSync(join(theirs, 'spwn-next'), { mode: 0o700 });
        const before = inventory(theirs);
        const engine = opened(p.home, {
            SPWN_ENGINE_SOCKET: join(theirs, 'spwn-next', 'engine.sock'),
            XDG_STATE_HOME: theirs,
        });
        const pid = await pidOf(p.home);
        const there = await answers(p.socket);
        await engine.stdin.end();

        // Then - it answered at the home's own place, and the folder elsewhere is as it was
        expect([
            pid,
            there,
            moved(before, inventory(theirs)),
            await endedWithin(engine),
        ]).toStrictEqual([engine.pid, true, [], 0]);
    }, 20_000);
});
