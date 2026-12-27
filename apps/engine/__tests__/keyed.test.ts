import type { Dialled } from '@spwn/core/kernel/command/lines';
import { toldLine } from '@spwn/core/kernel/command/wire';
import { background } from '@spwn/core/kernel/confirmation/context';
import { failed } from '@spwn/core/kernel/failure/failure';
import { Mode } from '@spwn/core/kernel/failure/mode';
import { heldFolder } from '@spwn/test/run';
import { chmodSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import { keyOf } from '../keyed.ts';
import type { Keying } from '../keyed.ts';
import { closed } from '../modes.ts';
import { entry, stateOf } from './__setup__/entry.ts';

// value: what one asking of the key did: the lines it sent the engine, what it printed, what it refused.
type Seen = { asked: string[]; printed: string; refused: string };

function blank(): Seen {
    return { asked: [], printed: '', refused: '' };
}

// value: an engine of this user that answers each connection with the one line handed, and keeps what it was asked.
function answering(line: string, seen: Seen, open = true): Keying {
    return {
        answers: async () => await Promise.resolve(open),
        dial: async (): Promise<Dialled> => {
            const lines = [new TextEncoder().encode(`${line}\n`)];
            return await Promise.resolve({
                close: () => {
                    lines.length = 0;
                },
                read: async () => await Promise.resolve(lines.shift()),
                write: (bytes: Uint8Array) => {
                    seen.asked.push(new TextDecoder().decode(bytes));
                },
            });
        },
        err: (text: string) => {
            seen.refused += text;
        },
        out: (text: string) => {
            seen.printed += text;
        },
    };
}

const LINE = 'ecdsa-sha2-nistp256 AAAAE2VjZHNhLXNoYTItbmlzdHAyNTYAAAAIbmlzdHAyNTYAAABBBGk=';
const PRINT = 'SHA256:2ZxW0Fz6cQ0u7mJ1dRj5pN3h0YkqXo8aU5sLwVt4eTg';

const keyed = toldLine({ answer: { fingerprint: PRINT, key: LINE, made: false }, kind: 'answer' });

// value: the engine's own refusal of a Mac with no device key, as the brick of the devices declares it.
const noKey = new Mode({
    code: 'device.no-key',
    repair: "pair the device from a build of Spwn that holds this Mac's device key",
    type: failed,
    when: 'no device key seals the book here, since this build reaches no Secure Enclave',
});

const homes: string[] = [];

afterAll(() => {
    for (const home of homes) {
        rmSync(home, { force: true, recursive: true });
    }
});

// invariant: a home of the proof's own under the short folder of the run, so the engine's socket path stays under 104 bytes.
function homed(): string {
    const home = heldFolder('k');
    homes.push(home);
    return home;
}

// value: a fake engine of this user on the socket of a home, its folder of state its user's alone, which answers each
// line asked with the one line handed, and keeps what it was asked.
function engineAnswering(
    home: string,
    line: string,
): { readonly lines: string[]; readonly server: Bun.UnixSocketListener<undefined> } {
    mkdirSync(stateOf(home), { mode: 0o700, recursive: true });
    const lines: string[] = [];
    const server = Bun.listen({
        socket: {
            data: (socket, bytes) => {
                lines.push(new TextDecoder().decode(bytes));
                socket.write(`${line}\n`);
                socket.end();
            },
        },
        unix: join(stateOf(home), 'engine.sock'),
    });
    return { lines, server };
}

// value: the entry run as `devices key` in a home, its input ended at once.
async function ranAsKey(home: string): Promise<{ exit: number; stderr: string; stdout: string }> {
    const run = Bun.spawn([process.execPath, entry, 'devices', 'key'], {
        env: { HOME: home },
        stderr: 'pipe',
        stdin: 'pipe',
        stdout: 'pipe',
    });
    await run.stdin.end();
    const [exit, stdout, stderr] = await Promise.all([
        run.exited,
        new Response(run.stdout).text(),
        new Response(run.stderr).text(),
    ]);
    return { exit, stderr, stdout };
}

describe('keyed', () => {
    test("devices key asks the engine for this Mac's device key by devices.key, and prints its line, then its fingerprint", async () => {
        // Given - an engine that answers this Mac's key
        const saw = blank();

        // When - the key is asked
        const exit = await keyOf(background(), answering(keyed, saw));

        // Then - one call asked, devices.key, the public line alone on the first line, its fingerprint on the second
        expect([exit, saw.asked.length, saw.printed, saw.refused]).toStrictEqual([
            0,
            1,
            `${LINE}\n${PRINT}\n`,
            '',
        ]);
        expect(saw.asked[0]).toContain('"call":"devices.key"');
    });

    test('with no engine of this user answering, devices key says Spwn is not open, and asks nothing', async () => {
        // Given - no engine answering on the socket
        const saw = blank();

        // When - the key is asked
        const exit = await keyOf(background(), answering(keyed, saw, false));

        // Then - closed, said with its repair, exit 1, nothing asked nor printed
        expect([exit, saw.asked, saw.printed, saw.refused]).toStrictEqual([
            1,
            [],
            '',
            `${closed.when}: Spwn Next\n  repair: ${closed.repair}\n`,
        ]);
    });

    test("the engine's refusal of the key is told on the stream of refusals, and nothing is printed", async () => {
        // Given - an engine of a Mac that holds no device key
        const saw = blank();
        const refusing = toldLine({ failure: noKey.of(''), kind: 'failure' });

        // When - the key is asked
        const exit = await keyOf(background(), answering(refusing, saw));

        // Then - its refusal told with its repair, exit 1, nothing printed
        expect([exit, saw.printed, saw.refused]).toStrictEqual([
            1,
            '',
            `${noKey.when}\n  repair: ${noKey.repair}\n`,
        ]);
    });

    test('an engine that answers no key line is refused with exit 1, and nothing is printed', async () => {
        // Given - an engine whose answer holds an empty key
        const saw = blank();
        const empty = toldLine({ answer: { fingerprint: '', key: '' }, kind: 'answer' });

        // When - the key is asked
        const exit = await keyOf(background(), answering(empty, saw));

        // Then - refused, nothing printed: two empty lines never pass for a key
        expect([exit, saw.printed, saw.refused === '']).toStrictEqual([1, '', false]);
    });

    test('the program inside Spwn Next answers devices key: it asks the engine of this user and prints the line', async () => {
        // Given - a fake engine of this user that answers this Mac's key
        const home = homed();
        const engine = engineAnswering(home, keyed);

        // When - the entry is run as devices key
        const said = await ranAsKey(home);
        engine.server.stop(true);

        // Then - the line and the fingerprint printed, nothing refused, devices.key asked
        expect([said.exit, said.stdout, said.stderr]).toStrictEqual([0, `${LINE}\n${PRINT}\n`, '']);
        expect(engine.lines.join('')).toContain('"call":"devices.key"');
    });

    test('the entry run as devices key with no engine of this user answering says Spwn is not open, and makes no folder', async () => {
        // Given - a home where no engine answers
        const home = homed();

        // When - the entry is run as devices key
        const said = await ranAsKey(home);

        // Then - closed, said with its repair, exit 1, nothing on its output, no folder of state made
        expect([
            said.exit,
            said.stdout,
            said.stderr,
            existsSync(join(home, '.local')),
        ]).toStrictEqual([1, '', `${closed.when}: Spwn Next\n  repair: ${closed.repair}\n`, false]);
    });

    test('the entry run as devices key never asks an engine whose socket stands in a folder open to others', async () => {
        // Given - a fake engine whose folder of state others may enter and list
        const home = homed();
        const engine = engineAnswering(home, keyed);
        chmodSync(stateOf(home), 0o755);

        // When - the entry is run as devices key
        const said = await ranAsKey(home);
        engine.server.stop(true);

        // Then - closed, exit 1, nothing printed, the socket never dialled for a call
        expect([said.exit, said.stdout, engine.lines]).toStrictEqual([1, '', []]);
    });
});
