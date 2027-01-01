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

export function homeOf(root = tmpdir()): string {
    const home = mkdtempSync(join(root, 'spwn-cli-'));
    made.push(home);
    return home;
}

// value: the folder of the state of a home, or of the door below it, made as the engine makes it, closed to others.
export function stateOf(home: string, below = ''): string {
    const state = join(home, '.local', 'state', 'spwn-next', below);
    mkdirSync(state, { mode: 0o700, recursive: true });
    chmodSync(state, 0o700);
    return state;
}

// value: an engine of a home that answers these calls over the program's own wire, at its socket or the one of a door.
export function answering(home: string, handlers: readonly Handler[], below = ''): () => void {
    type Held = { readonly heard: (chunk?: Uint8Array) => void };
    const path = join(stateOf(home, below), 'engine.sock');
    const listener = Bun.listen<Held>({
        socket: {
            close: (socket) => {
                socket.data.heard();
            },
            data: (socket, chunk) => {
                socket.data.heard(new Uint8Array(chunk));
            },
            open: async (socket) => {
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
                    read: async () => {
                        const { value } = await reading.read();
                        return value;
                    },
                    write: (bytes: Uint8Array) => {
                        socket.write(bytes);
                    },
                };
                await serve(background(), connection, handlers).catch(() => undefined);
                socket.end();
            },
        },
        unix: path,
    });
    chmodSync(path, 0o600);
    return () => {
        listener.stop(true);
    };
}

// value: an engine of a home, or behind its door, that keeps the words of each call it is sent, then hangs up.
export function hearing(
    home: string,
    below = '',
): { readonly sent: () => string; readonly stop: () => void } {
    const state = stateOf(home, below);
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
// it is given, or by one command with no shell. A line answers what it printed on each stream, a stream no line
// redirects being the terminal.
export class Seat {
    readonly #folder: string;
    #lines = 0;
    readonly #shell: Bun.Subprocess;
    #shown = '';

    constructor(home: string, words = '') {
        this.#folder = mkdtempSync(join(home, 'seat-'));
        const alone = [process.execPath, entry, ...words.split(' ')];
        this.#shell = Bun.spawn(words === '' ? ['/bin/sh'] : alone, {
            cwd: home,
            env: { HOME: home, PS1: '', TERM: 'xterm' },
            terminal: {
                data: (_terminal, data) => {
                    this.#shown += new TextDecoder().decode(data);
                },
            },
        });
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

    // value: the name of this terminal, lent to a command started elsewhere: its shell gave way to a program that reads
    // nothing, so what is struck here waits for that command.
    async lent(): Promise<string> {
        const at = join(this.#folder, 'lent');
        this.struck(`ps -o tty= -p $$ > '${at}.part'; mv '${at}.part' '${at}'; exec sleep 1000\n`);
        while (!existsSync(at)) {
            await Bun.sleep(10);
        }
        return `/dev/${readFileSync(at, 'utf8').trim()}`;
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

    // value: the settings of the terminal, without the mark a Mac keeps until the next read once it edits lines again.
    settings(): readonly (number | undefined)[] {
        const {
            controlFlags,
            inputFlags,
            localFlags = 0,
            outputFlags,
        } = this.#shell.terminal ?? {};
        return [controlFlags, inputFlags, localFlags % 0x20_00_00_00, outputFlags];
    }

    // value: how the command alone at this terminal ended, by the keys struck or the signal sent.
    async ended(by: string): Promise<number> {
        if (by === 'SIGTERM') {
            this.#shell.kill(by);
        } else {
            this.struck(by);
        }
        return await this.#shell.exited;
    }

    async closed(): Promise<void> {
        this.#shell.kill('SIGKILL');
        await this.#shell.exited;
        this.#shell.terminal?.close();
    }
}

const seats: Seat[] = [];

export function seatIn(home: string, words = ''): Seat {
    const seat = new Seat(home, words);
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
