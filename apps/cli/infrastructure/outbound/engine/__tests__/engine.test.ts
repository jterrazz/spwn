import type { Handler } from '@spwn/core/kernel/call/call';
import { bind } from '@spwn/core/kernel/call/call';
import { Program } from '@spwn/core/kernel/command/command';
import type { Dialled } from '@spwn/core/kernel/command/lines';
import { background } from '@spwn/core/kernel/confirmation/context';
import { wire } from '@spwn/core/kernel/schema/schema';
import { trusted } from '@spwn/engine/dialled';
import type { Looked } from '@spwn/engine/dialled';
import { describe, expect, test } from 'vitest';

import { asksHelp } from '../../../../application/command/options.ts';
import { closed as notOpen } from '../../../../application/gateway/engine.ts';
import { reached, Socket } from '../engine.ts';

// value: the user the command line runs as in these proofs, and another.
const self = 501;
const other = 502;

// value: what the system says of the files of one folder, by their path, read with no link followed.
function looking(
    files: Readonly<Record<string, Looked>>,
): (path: string) => Promise<Looked | undefined> {
    return async (path) => await Promise.resolve(files[path]);
}

// value: the engine's socket and its folder as the engine leaves them: a socket of its user, in a folder of its user
// closed to others.
const stateFolder: Looked = { kind: 'folder', mode: 0o4_0700, uid: self };
const engineSocket: Looked = { kind: 'socket', mode: 0o14_0755, uid: self };
const sound: Readonly<Record<string, Looked>> = {
    '/home/state': stateFolder,
    '/home/state/engine.sock': engineSocket,
};

// value: a call that destroys, and names its word, as the memory's reset does.
function reset(): Handler {
    return bind(
        {
            answers: wire.document('', {}),
            confirm: () => ({ consequence: 'everything' }),
            errors: [],
            example: 'memory reset --confirm reset',
            inputs: {},
            mark: 'confirm',
            name: 'memory.reset',
            summary: 'Empty the memory.',
            word: 'reset',
        },
        async () => await Promise.resolve({}),
    );
}

// value: a dial that opens a connection the engine never answers on, and keeps every line written to it.
function recording(written: string[]): (path: string) => Promise<Dialled> {
    const decoder = new TextDecoder();
    const answered: Uint8Array[] = [];
    return async () =>
        await Promise.resolve({
            close: () => {
                answered.length = 0;
            },
            read: async () => await Promise.resolve(answered.shift()),
            write: (bytes: Uint8Array) => {
                written.push(decoder.decode(bytes));
            },
        });
}

// value: a bound that never tells, so an engine is open whenever its dial opens.
async function untold(): Promise<void> {
    const { promise } = Promise.withResolvers<undefined>();
    await promise;
}

// value: what a command typed through the socket wrote to the engine, and whether it was refused.
async function typed(
    ...words: readonly string[]
): Promise<readonly [written: readonly string[], refused: boolean]> {
    const written: string[] = [];
    const socket = new Socket({
        bound: untold,
        dial: recording(written),
        look: looking(sound),
        path: '/home/state/engine.sock',
        uid: self,
        program: new Program({
            calls: [reset()],
            name: 'spwn-next',
        }),
    });
    try {
        await socket.ask(background(), words, () => undefined);
    } catch {
        return [written, true];
    }
    return [written, false];
}

// value: a connection that counts the times it was closed.
function connection(): { readonly close: () => void; readonly closed: () => number } {
    let times = 0;
    return {
        close: () => {
            times += 1;
        },
        closed: () => times,
    };
}

// value: a bound that ends only when its signal is aborted, which keeps the signal it was handed.
function held(): {
    readonly bound: (cancelled: AbortSignal) => Promise<void>;
    readonly signal: () => AbortSignal | undefined;
} {
    let kept: AbortSignal | undefined;
    return {
        bound: async (cancelled) => {
            kept = cancelled;
            const { promise, resolve } = Promise.withResolvers<undefined>();
            cancelled.addEventListener('abort', () => {
                resolve(undefined);
            });
            await promise;
        },
        signal: () => kept,
    };
}

// value: a bound already told.
async function told(): Promise<void> {
    await Promise.resolve();
}

function helpBoundary(): void {
    // Given - a command flag, the same word passed to a guest and a plain listing
    const asks = [
        asksHelp(['machines', 'stop', '--help']),
        asksHelp(['machines', 'exec', 'dev', '--', 'ls', '--help']),
        asksHelp(['machines', 'list']),
    ];

    // Then - only the flag before the separator asks Spwn for help
    expect(asks).toStrictEqual([true, false, false]);
}

describe('engine', () => {
    test('the engine is open when a dial to its socket opens, and that connection is closed', async () => {
        // Given - a dial that opens at once under a bound that never tells, and a socket with no path
        const opened = connection();
        const waiting = held();
        const answers = [
            await reached('engine.sock', waiting.bound, async () => await Promise.resolve(opened)),
            await reached('', waiting.bound, async () => await Promise.resolve(opened)),
        ];

        // Then - the first is open, its connection closed once, and the bound's wait let go
        expect([answers, opened.closed(), waiting.signal()?.aborted]).toStrictEqual([
            [true, false],
            1,
            true,
        ]);
    });

    test('a dial that fails, or does not end within its bound, finds Spwn closed', async () => {
        // Given - a dial that is refused, and one that never ends under a bound already told
        const { promise: never } = Promise.withResolvers<never>();
        const answers = [
            await reached(
                'engine.sock',
                held().bound,
                async () => await Promise.reject(new Error('refused')),
            ),
            await reached('engine.sock', told, async () => await never),
        ];

        // Then - both are closed
        expect(answers).toStrictEqual([false, false]);
    });

    test('a connection that opens after the bound is still closed', async () => {
        // Given - a dial that opens only once the bound has told
        const shut = Promise.withResolvers<number>();
        let closed = 0;
        const opened = {
            close: () => {
                closed += 1;
                shut.resolve(closed);
            },
        };
        const gate = Promise.withResolvers<typeof opened>();
        const answer = await reached('engine.sock', told, async () => await gate.promise);
        const before = closed;
        gate.resolve(opened);

        // Then - the bound answered first, closed, and the late connection was closed once it opened
        expect([answer, before, await shut.promise]).toStrictEqual([false, 0, 1]);
    });

    test(
        'a --help asks the help only among the words of the command, never after --',
        helpBoundary,
    );

    // invariant: a destructive command asks for its typed word: a `--yes` given to a call that names its word is
    // refused before the call crosses the socket, so the engine is never asked it.
    test('a yes given to a call that names its word never reaches the engine', async () => {
        // Given - an engine open on its socket, which declares the reset of the memory, named by `reset`

        // When - the reset is typed with `--yes`, then with its word
        const [yes, refused] = await typed('memory', 'reset', '--yes');
        const [worded] = await typed('memory', 'reset', '--confirm', 'reset');

        // Then - the yes is refused and writes nothing, and the word typed crosses as one line
        expect([yes, refused]).toStrictEqual([[], true]);
        expect(worded).toHaveLength(1);
    });

    // invariant: the command line dials the engine's socket only when it is a socket, not a link, of the user it runs
    // as, in a folder of that user closed to others (0700); anything else is no engine of his, and is never dialled.
    test('the socket is dialled only when it is a socket of its user in a folder closed to others', async () => {
        // Given - the engine's socket as the engine leaves it, then each part of it changed
        const socketPath = '/home/state/engine.sock';
        const judged: boolean[] = [];
        for (const files of [
            sound,
            { ...sound, [socketPath]: { ...engineSocket, kind: 'link' } },
            { ...sound, [socketPath]: { ...engineSocket, kind: 'file' } },
            { ...sound, [socketPath]: { ...engineSocket, uid: other } },
            { ...sound, '/home/state': { ...stateFolder, mode: 0o4_0755 } },
            { ...sound, '/home/state': { ...stateFolder, mode: 0o4_0710 } },
            { ...sound, '/home/state': { ...stateFolder, uid: other } },
            { ...sound, '/home/state': { ...stateFolder, kind: 'link' } },
            { '/home/state': stateFolder },
        ] satisfies readonly Readonly<Record<string, Looked>>[]) {
            judged.push(await trusted(socketPath, looking(files), self));
        }

        // Then - the socket the engine left alone is trusted
        expect(judged).toStrictEqual([
            true,
            false,
            false,
            false,
            false,
            false,
            false,
            false,
            false,
        ]);
    });

    test('a socket that is not the engine of its user is never dialled, and finds Spwn closed', async () => {
        // Given - a link at the engine's socket, and a dial that counts the times it is asked
        let dials = 0;
        const socket = new Socket({
            bound: untold,
            dial: async () => {
                dials += 1;
                return await recording([])('');
            },
            look: looking({
                ...sound,
                '/home/state/engine.sock': { kind: 'link', mode: 0o12_0755, uid: self },
            }),
            path: '/home/state/engine.sock',
            program: new Program({ calls: [reset()], name: 'spwn-next' }),
            uid: self,
        });

        // When - a call is asked
        const refused = await socket
            .ask(background(), ['memory', 'reset', '--confirm', 'reset'], () => undefined)
            .then(() => undefined)
            .catch((error: unknown) => error);

        // Then - nothing was dialled, and Spwn is closed
        expect([dials, refused === notOpen]).toStrictEqual([0, true]);
    });

    // invariant: the dial a call crosses is judged on its own, never on the word of the dial that found Spwn open: a
    // socket swapped for a link between the two is never dialled for the call.
    test('a socket trusted when Spwn is found open and not when the call dials is never dialled for the call', async () => {
        // Given - a socket the system sees as the engine's for the check of the open engine, then as a link
        let looks = 0;
        let dials = 0;
        const swapped: Readonly<Record<string, Looked>> = {
            ...sound,
            '/home/state/engine.sock': { kind: 'link', mode: 0o12_0755, uid: self },
        };
        const socket = new Socket({
            bound: untold,
            dial: async () => {
                dials += 1;
                return await recording([])('');
            },
            look: async (path) => {
                looks += 1;
                return await looking(looks <= 2 ? sound : swapped)(path);
            },
            path: '/home/state/engine.sock',
            program: new Program({ calls: [reset()], name: 'spwn-next' }),
            uid: self,
        });

        // When - a call is asked
        const refused = await socket
            .ask(background(), ['memory', 'reset', '--confirm', 'reset'], () => undefined)
            .then(() => undefined)
            .catch((error: unknown) => error);

        // Then - the open engine was dialled once, looked at twice, and the call never dialled but refused
        expect([dials, looks, refused === undefined]).toStrictEqual([1, 4, false]);
    });
});
