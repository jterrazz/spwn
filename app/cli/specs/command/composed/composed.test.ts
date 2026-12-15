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
    // invariant: the shipped command line composes the reach of `machines ssh`, `exec` and `unlock` over the seat of
    // this terminal, as the Go's `main.go` does: `ssh` and `unlock`, typed by a person, are refused with no person here,
    // exit 2, before the engine is asked; `exec` runs a command and needs none, so a script asks the engine, and Spwn
    // closed is exit 3. None exits 0 having run nothing.
    test('the reach is composed: ssh and unlock need a person, exec asks the engine with none', async () => {
        // Given - a home with no engine
        const home = homeOf();

        // When - each reach is typed with no terminal
        const ended: (readonly [number, boolean, boolean])[] = [];
        for (const args of [
            ['machines', 'ssh', 'build'],
            ['machines', 'exec', 'build', '--', 'true'],
            ['machines', 'unlock', 'mini'],
        ]) {
            const { err, exit } = await told(home, args);
            ended.push([exit, err.includes('needs a person'), err.includes('not open')]);
        }

        // Then - ssh and unlock say they need a person; exec found Spwn closed
        expect(ended).toStrictEqual([
            [2, true, false],
            [3, false, true],
            [2, true, false],
        ]);
    });

    // invariant: the shipped command line declares every call of the program, the core's, the Library's, the journal's
    // and the extensions' beside the engine's own, as the Go's composed the whole program (plan amendment 107 (a)): a
    // call of the core is asked of the engine, never refused locally as a call of no name.
    test('every call of the program is declared, so a call of the core asks the engine', async () => {
        // Given - a home with no engine
        const home = homeOf();

        // When - calls of the core, the Library and the journal are typed
        const ended: (readonly [number, boolean])[] = [];
        for (const args of [
            ['machines', 'list'],
            ['images', 'list'],
            ['library', 'list'],
            ['journal', 'show'],
        ]) {
            const { err, exit } = await told(home, args);
            ended.push([exit, err.includes('not open')]);
        }

        // Then - each found Spwn closed, none refused as a call of no name
        expect(ended).toStrictEqual([
            [3, true],
            [3, true],
            [3, true],
            [3, true],
        ]);
    });

    // invariant: the bare nouns the program's extensions declare are words of the shipped command line: typed alone,
    // each reaches its call, so Spwn closed says it is not open, exit 3, and never that no call has that name.
    test('the bare nouns of the extensions reach their calls', async () => {
        // Given - a home with no engine
        const home = homeOf();

        // When - each bare noun of the extensions is typed alone
        const ended: (readonly [number, boolean])[] = [];
        for (const noun of ['automations', 'ports']) {
            const { err, exit } = await told(home, [noun]);
            ended.push([exit, err.includes('not open')]);
        }

        // Then - each found Spwn closed
        expect(ended).toStrictEqual([
            [3, true],
            [3, true],
        ]);
    });

    // invariant: the terminal's PATH is sent to the engine with the doctor alone (plan amendment 121 (a)): a call other
    // than the doctor, asked from a terminal that sets a PATH, carries no word of that PATH.
    test('the PATH of the terminal is sent with the doctor alone, never with another call', async () => {
        // Given - a home whose socket keeps what each connection sends, then ends it, and a terminal's PATH of its own
        const home = homeOf();
        const sent: string[] = [];
        const listener = Bun.listen({
            socket: {
                data: (socket, data) => {
                    sent.push(data.toString());
                    socket.end();
                },
            },
            unix: join(stateOf(home), 'engine.sock'),
        });
        const path = '/tmp/a-path-of-the-terminal';

        // When - the doctor, the status and the list of the machines are asked from that terminal
        const asked: string[] = [];
        for (const args of [['doctor'], ['status'], ['machines', 'list']]) {
            sent.splice(0);
            const done = Bun.spawn([process.execPath, entry, ...args], {
                env: { HOME: home, PATH: path },
                stderr: 'ignore',
                stdin: 'ignore',
                stdout: 'ignore',
            });
            await done.exited;
            asked.push(sent.join(''));
        }
        listener.stop(true);

        // Then - the doctor carried the PATH, and neither other call carried it
        expect(asked.map((one) => [one !== '', one.includes(path)])).toStrictEqual([
            [true, true],
            [true, false],
            [true, false],
        ]);
    });

    // invariant: with no engine, the doctor answered by the command line says nothing false of the PATH: a terminal that
    // sets no PATH sends none (plan amendment 121 (a)), so the doctor judges none, and says that Spwn is not open.
    test('the doctor of Spwn closed judges no PATH it was not sent', async () => {
        // Given - a home with no engine
        const home = homeOf();

        // When - the doctor is asked as data
        const done = Bun.spawn([process.execPath, entry, 'doctor', '--json'], {
            env: { HOME: home },
            stderr: 'ignore',
            stdin: 'ignore',
            stdout: 'pipe',
        });
        const [exit, answered] = await Promise.all([done.exited, new Response(done.stdout).text()]);

        // Then - the one finding is that Spwn is not open
        expect([
            exit,
            [...answered.matchAll(/"check":"(?<check>[^"]*)"/gu)].map(
                (found) => found.groups?.check,
            ),
        ]).toStrictEqual([0, ['open']]);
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

        // When - the machines are listed in each home
        const byLink = await told(linked, ['machines', 'list']);
        const inOpenFolder = await told(open, ['machines', 'list']);
        const exits = [byLink.exit, inOpenFolder.exit];
        await told(sound, ['machines', 'list']);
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
