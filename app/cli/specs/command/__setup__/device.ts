import type { Handler } from '@spwn/core/kernel/call/call';
import { serve } from '@spwn/core/kernel/command/wire';
import { background } from '@spwn/core/kernel/confirmation/context';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// value: the shipped command line's entry, run by the Bun that runs the proof.
const entry = fileURLToPath(new URL('../../../spwn.bin.ts', import.meta.url));

// value: the homes the proofs made, under a short root so the socket's path holds under 104 bytes.
const made: string[] = [];

export function homeOf(): string {
    const home = mkdtempSync(join(tmpdir(), 'spwn-cli-'));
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

// value: an engine of a home that answers these calls over the program's own wire.
export function answering(home: string, handlers: readonly Handler[]): () => void {
    type Held = { readonly heard: (chunk?: Uint8Array) => void };
    const listener = Bun.listen<Held>({
        socket: {
            close: (socket) => {
                socket.data.heard();
            },
            data: (socket, chunk) => {
                socket.data.heard(new Uint8Array(chunk));
            },
            open: (socket) => {
                const reading = new ReadableStream<Uint8Array>({
                    start: (controller) => {
                        let open = true;
                        socket.data = {
                            heard: (chunk) => {
                                if (chunk !== undefined) {
                                    controller.enqueue(chunk);
                                } else if (open) {
                                    open = false;
                                    controller.close();
                                }
                            },
                        };
                    },
                }).getReader();
                const connection = {
                    read: async () => (await reading.read()).value,
                    write: (bytes: Uint8Array) => {
                        socket.write(bytes);
                    },
                };
                serve(background(), connection, handlers).then(
                    () => {
                        socket.end();
                    },
                    () => {
                        socket.end();
                    },
                );
            },
        },
        unix: join(stateOf(home), 'engine.sock'),
    });
    return () => {
        listener.stop(true);
    };
}

// value: an engine of a home that keeps the words of each call it is sent, then hangs up.
export function hearing(home: string): { readonly sent: () => string; readonly stop: () => void } {
    const state = stateOf(home);
    let sent = '';
    const listener = Bun.listen({
        socket: {
            data: (socket, data) => {
                sent += data.toString();
                socket.end();
            },
        },
        unix: join(state, 'engine.sock'),
    });
    return {
        sent: () => {
            const heard = sent;
            sent = '';
            return heard;
        },
        stop: () => {
            listener.stop(true);
        },
    };
}

// value: one terminal of a home, a session of its own on a device of its own, held open by a shell that runs each line
// it is given. A line answers what it printed on each stream, a stream no line redirects being the terminal.
export class Seat {
    readonly #folder: string;
    #lines = 0;
    readonly #shell: Bun.Subprocess;
    #shown = '';

    constructor(home: string) {
        this.#folder = mkdtempSync(join(home, 'seat-'));
        this.#shell = Bun.spawn(['/bin/sh'], {
            cwd: home,
            env: { HOME: home, PS1: '', TERM: 'xterm' },
            terminal: {
                data: (_terminal, data) => {
                    this.#shown += new TextDecoder().decode(data);
                },
            },
        });
        this.#shell.terminal?.write('stty -echo\n');
    }

    async typed(
        words: string,
        to = '2> "$E" > "$O"',
    ): Promise<{ readonly err: string; readonly exit: number; readonly out: string }> {
        this.#lines += 1;
        const at = join(this.#folder, String(this.#lines));
        const line = `O='${at}.out' E='${at}.err'; '${process.execPath}' '${entry}' ${words} ${to}; echo $? > '${at}.part'; mv '${at}.part' '${at}.exit'\n`;
        this.#shell.terminal?.write(line);
        while (!existsSync(`${at}.exit`)) {
            await Bun.sleep(10);
        }
        const said = (kind: string): string =>
            existsSync(`${at}.${kind}`) ? readFileSync(`${at}.${kind}`, 'utf8') : '';
        return { err: said('err'), exit: Number(said('exit')), out: said('out') };
    }

    // value: the keys a person strikes while a program holds the terminal, with no end of line added.
    struck(keys: string): void {
        this.#shell.terminal?.write(keys);
    }

    // value: waits until the terminal showed a text, and answers all it showed.
    async showing(text: string): Promise<string> {
        while (!this.#shown.includes(text)) {
            await Bun.sleep(10);
        }
        return this.shown();
    }

    shown(): string {
        const shown = this.#shown;
        this.#shown = '';
        return shown;
    }

    async closed(): Promise<void> {
        this.#shell.kill('SIGKILL');
        await this.#shell.exited;
        this.#shell.terminal?.close();
    }
}

const seats: Seat[] = [];

export function seatIn(home: string): Seat {
    const seat = new Seat(home);
    seats.push(seat);
    return seat;
}

// value: closes every terminal and takes away every home the proof made.
export async function left(): Promise<void> {
    await Promise.all(
        seats.splice(0).map(async (seat) => {
            await seat.closed();
        }),
    );
    for (const home of made.splice(0)) {
        rmSync(home, { force: true, recursive: true });
    }
}
