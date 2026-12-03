import { existsSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { endedWithin, entry, startedIn, stateOf } from './__setup__/entry.ts';

const homes: string[] = [];

afterAll(() => {
    for (const home of homes) {
        rmSync(home, { force: true, recursive: true });
    }
});

// invariant: a home of the proof's own under `/tmp` resolved, so the engine's socket path stays under 104 bytes.
function homed(): string {
    const home = realpathSync(mkdtempSync('/tmp/c'));
    homes.push(home);
    return home;
}

// value: what the entry said and how it ended, run from a folder of a home with stdin closed.
function ranFrom(
    home: string,
    args: readonly string[] = [],
): { code: number; err: string; out: string } {
    const run = Bun.spawnSync([process.execPath, entry, ...args], {
        cwd: home,
        env: { HOME: home },
        stdin: new Uint8Array(),
        timeout: 10_000,
    });
    return { code: run.exitCode, err: run.stderr.toString(), out: run.stdout.toString() };
}

// value: whether a socket at that path takes a connection within ten seconds, asked again every 50 milliseconds.
async function answering(path: string): Promise<boolean> {
    for (let tries = 0; tries < 200; tries += 1) {
        if (await taken(path)) {
            return true;
        }
        await Bun.sleep(50);
    }
    return false;
}

// value: the first bytes an ssh agent at that path answers to a request of its identities, none once it closed or
// five seconds passed.
async function identities(path: string): Promise<Uint8Array> {
    const reply = Promise.withResolvers<Uint8Array>();
    const asking = await Bun.connect({
        socket: {
            close: () => {
                reply.resolve(new Uint8Array());
            },
            data: (_socket, bytes) => {
                reply.resolve(new Uint8Array(bytes));
            },
        },
        unix: path,
    });
    asking.write(new Uint8Array([0, 0, 0, 1, 11]));
    const said = await Promise.race([reply.promise, late()]);
    asking.end();
    return said;
}

// value: no bytes, five seconds later.
async function late(): Promise<Uint8Array> {
    await Bun.sleep(5000);
    return new Uint8Array();
}

// value: whether a socket at that path takes a connection now, which is closed at once.
async function taken(path: string): Promise<boolean> {
    try {
        const connected = await Bun.connect({ socket: { data: () => undefined }, unix: path });
        connected.end();
        return true;
    } catch {
        return false;
    }
}

// invariant: the engine as engine.bin.ts composes it: the child of one plan when started as one, the configuration
// file of the folder it starts in read, and its link joined, so its ssh agent answers.
describe('composing', () => {
    test('internal root-plan is the child of one plan: it reads the engine on its input, ends with it, and opens no engine', () => {
        // Given - the entry run as `internal root-plan` in a home, its input ended at once
        const home = homed();
        const run = ranFrom(home, ['internal', 'root-plan']);

        // Then - it read no request and said so as the oracle's child does, and no folder of an engine's state was made
        expect([
            run.code,
            run.out,
            run.err,
            existsSync(join(home, '.local', 'state')),
        ]).toStrictEqual([1, '', 'error: EOF\n', false]);
    });

    test('a configuration file of the folder the engine starts in that holds no sections refuses the start, and binds nothing', () => {
        // Given - a folder whose configuration.yaml is a list, the engine started from it
        const home = homed();
        writeFileSync(join(home, 'configuration.yaml'), '- one\n- two\n', { mode: 0o600 });
        const run = ranFrom(home);
        const [first] = run.err.split('\n');
        const socket = join(stateOf(home), 'engine.sock');

        // Then - it is refused as a configuration the engine cannot read, the file named, and no socket is left
        expect([run.code, first, existsSync(socket)]).toStrictEqual([
            2,
            'the configuration of the program names a key nothing declares, or gives one a value of another kind: the file: configuration.yaml is not sections of keys: it is not a map of sections',
            false,
        ]);
    });

    test('the configuration file of the folder the engine starts in is read: a section no part declares refuses the start', () => {
        // Given - a folder whose configuration.yaml names a section of keys nothing declares
        const home = homed();
        writeFileSync(join(home, 'configuration.yaml'), 'nobody:\n  word: yes\n', { mode: 0o600 });
        const run = ranFrom(home);

        // Then - it is refused by the configuration, naming what it read
        expect([run.code, run.err.includes('nobody')]).toStrictEqual([2, true]);
    });

    test("the engine's ssh agent answers once its link is joined: a request of the identities is answered", async () => {
        // Given - the engine started in a home until its agent answers
        const home = homed();
        const opened = startedIn(home, home);
        const agent = join(stateOf(home), 'agent.sock');
        const ready = await answering(agent);

        // When - the agent is asked its identities, as ssh asks them
        const said = await identities(agent);
        await opened.stdin.end();
        const ended = await endedWithin(opened);

        // Then - an answer of the ssh agent's own protocol, a length then its kind, and an engine ended well
        expect([ready, said.length >= 5, ended]).toStrictEqual([true, true, 0]);
    }, 20_000);
});
