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

    // invariant: with no engine, the doctor answered by the command line says nothing false of the PATH: the command
    // line reads no PATH (K-01, plan amendment 106), so the doctor judges none, and says that Spwn is not open.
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

    // invariant: the doctor judges the PATH of the terminal that asks it (plan amendment 121 (a)): a terminal whose
    // PATH holds no program named spwn-next is told so, one whose PATH holds it first is not.
    test('the doctor of Spwn closed judges the PATH of the terminal that asks it', async () => {
        // Given - a home with no engine, a folder holding no spwn-next, and one holding it
        const home = homeOf();
        const empty = homeOf();
        const holding = homeOf();
        symlinkSync(process.execPath, join(holding, 'spwn-next'));

        // When - the doctor is asked as data from a terminal searching each folder
        const checks = [];
        for (const path of [empty, holding]) {
            const done = Bun.spawn([process.execPath, entry, 'doctor', '--json'], {
                env: { HOME: home, PATH: path },
                stderr: 'ignore',
                stdin: 'ignore',
                stdout: 'pipe',
            });
            const [, answered] = await Promise.all([done.exited, new Response(done.stdout).text()]);
            checks.push(
                [...answered.matchAll(/"check":"(?<check>[^"]*)"/gu)].map(
                    (found) => found.groups?.check,
                ),
            );
        }

        // Then - the PATH with no spwn-next is said, and the one that holds it is not
        expect(checks).toStrictEqual([['install', 'open'], ['open']]);
    });

    // invariant: the terminal's PATH reaches the doctor alone: of every file of the product, only the command line's
    // composition root takes it from K-01's adapter (plan amendment 121 (a)).
    test("the terminal's PATH is taken from the adapter by the command line's composition root alone", async () => {
        // Given - every TypeScript file of the product, its proofs left out
        const root = fileURLToPath(new URL('../../../../../', import.meta.url));
        const takers: string[] = [];
        for await (const file of new Bun.Glob('{app,core,extensions,packages}/**/*.ts').scan({ cwd: root })) {
            if (/(?:^|\/)(?:specs|__tests__|node_modules|\.artifacts)\//u.test(file)) {
                continue;
            }
            // When - each is read for the adapter's reader of the PATH
            if ((await Bun.file(join(root, file)).text()).includes('terminalPath')) {
                takers.push(file);
            }
        }

        // Then - the adapter, its brick's composition and the command line's root alone name it
        expect(takers.toSorted()).toStrictEqual([
            'app/cli/spwn.bin.ts',
            'core/engine/engine/composition.ts',
            'core/engine/engine/internal/infrastructure/process/environment.ts',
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
