import { chmodSync, mkdirSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, test } from 'vitest';

// value: the shipped command line's entry, run by the Bun that runs the proof.
const entry = fileURLToPath(new URL('../../../spwn.bin.ts', import.meta.url));

// value: the homes the proofs made, under a short root so the socket's path holds under 104 bytes.
const made: string[] = [];

function homeOf(): string {
    const home = mkdtempSync('/tmp/spwn-cli-');
    made.push(home);
    return home;
}

// value: the folder of the state of a home, made as the engine makes it, closed to others.
function stateOf(home: string): string {
    const state = join(home, '.local', 'state', 'spwn-next');
    mkdirSync(state, { mode: 0o700, recursive: true });
    chmodSync(state, 0o700);
    return state;
}

// value: what the command line said and how it ended, asked in a home with no terminal.
async function told(
    home: string,
    args: readonly string[],
): Promise<{ readonly err: string; readonly exit: number }> {
    const done = Bun.spawn([process.execPath, entry, ...args], {
        env: { HOME: home },
        stderr: 'pipe',
        stdin: 'ignore',
        stdout: 'ignore',
    });
    const [exit, err] = await Promise.all([done.exited, new Response(done.stderr).text()]);
    return { err, exit };
}

// value: a socket that ends every connection at once, and counts them.
function listening(path: string): {
    readonly connections: () => number;
    readonly stop: () => void;
} {
    let connections = 0;
    const listener = Bun.listen({
        socket: {
            data: () => undefined,
            open: (socket) => {
                connections += 1;
                socket.end();
            },
        },
        unix: path,
    });
    return {
        connections: () => connections,
        stop: () => {
            listener.stop(true);
        },
    };
}

afterEach(() => {
    for (const home of made.splice(0)) {
        rmSync(home, { force: true, recursive: true });
    }
});

describe('composed', () => {
    // invariant: the shipped command line composes the reach of `machines ssh`, `exec` and `unlock`, so their words
    // never fall through to the engine; with no seat composed each is refused as needing a person, exit 2, before the
    // engine is asked, and never exits 0 having run nothing.
    test('the reach is composed, and refused with no person before the engine is asked', async () => {
        // Given - a home with no engine
        const home = homeOf();

        // When - each reach is typed with no terminal
        const ended: (readonly [number, boolean])[] = [];
        for (const args of [
            ['machines', 'ssh', 'build'],
            ['machines', 'exec', 'build', '--', 'true'],
            ['machines', 'unlock', 'mini'],
        ]) {
            const { err, exit } = await told(home, args);
            ended.push([exit, err.includes('needs a person')]);
        }

        // Then - each says it needs a person, none says that Spwn is not open
        expect(ended).toStrictEqual([
            [2, true],
            [2, true],
            [2, true],
        ]);
    });

    // invariant: the command line dials the engine's socket only when it is a socket of its user, not a link, in a
    // folder closed to others: a link to a listening socket, or a socket in a folder others may enter, is never dialled.
    test('a socket that is a link, or in a folder open to others, is never dialled', async () => {
        // Given - a link to a socket elsewhere, a socket in an open folder, and one the engine would leave
        const outside = homeOf();
        const elsewhere = listening(join(outside, 'elsewhere.sock'));
        const linked = homeOf();
        symlinkSync(join(outside, 'elsewhere.sock'), join(stateOf(linked), 'engine.sock'));
        const open = homeOf();
        const openState = stateOf(open);
        chmodSync(openState, 0o755);
        const inOpen = listening(join(openState, 'engine.sock'));
        const sound = homeOf();
        const inSound = listening(join(stateOf(sound), 'engine.sock'));

        // When - the status is asked in each home
        const byLink = await told(linked, ['status']);
        const inOpenFolder = await told(open, ['status']);
        const exits = [byLink.exit, inOpenFolder.exit];
        await told(sound, ['status']);
        elsewhere.stop();
        inOpen.stop();
        inSound.stop();

        // Then - the link and the open folder were never dialled and found Spwn closed; the sound socket was
        expect([exits, elsewhere.connections(), inOpen.connections()]).toStrictEqual([
            [3, 3],
            0,
            0,
        ]);
        expect(inSound.connections()).toBeGreaterThan(0);
    });
});
