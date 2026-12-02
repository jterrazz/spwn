import { background } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { serveRoot } from '../../composition.ts';
import type { Command, Ran } from '../../contract/local.ts';
import type { Admin, Child, Reader, Writer } from '../../contract/root.ts';
import { Recorded } from './runner.adapter.ts';

export const context = background();

export function admin(does: string, ...run: readonly string[]): Admin {
    const [program = '', ...args] = run;
    return { command: { args, program }, does };
}

export function command(...run: readonly string[]): Command {
    const [program = '', ...args] = run;
    return { args, program };
}

const encoder = new TextEncoder();

// value: one pipe in this process: what is written is read in order, and a read after its closing, once everything
// written was read, answers nothing.
export function pipe(): { readonly reader: Reader; readonly writer: Writer } {
    const chunks: Uint8Array[] = [];
    const waiting: ((chunk: Uint8Array | undefined) => void)[] = [];
    let closed = false;
    return {
        reader: {
            read: async () => {
                const next = chunks.shift();
                if (next !== undefined || closed) {
                    return await Promise.resolve(next);
                }
                const { promise, resolve } = Promise.withResolvers<Uint8Array | undefined>();
                waiting.push(resolve);
                return await promise;
            },
        },
        writer: {
            close: async () => {
                closed = true;
                for (const told of waiting.splice(0)) {
                    told(undefined);
                }
                await Promise.resolve();
            },
            write: async (bytes) => {
                if (closed) {
                    throw new Error('the pipe is closed');
                }
                const told = waiting.shift();
                if (told === undefined) {
                    chunks.push(bytes);
                } else {
                    told(bytes);
                }
                await Promise.resolve();
            },
        },
    };
}

// value: what is written in this process, kept as one text.
export function collected(): { readonly said: () => string; readonly writer: Writer } {
    const decoder = new TextDecoder();
    let said = '';
    return {
        said: () => said,
        writer: {
            close: async () => {
                await Promise.resolve();
            },
            write: async (bytes) => {
                said += decoder.decode(bytes, { stream: true });
                await Promise.resolve();
            },
        },
    };
}

// value: a text read whole, then nothing.
export function text(written: string): Reader {
    const chunks = [encoder.encode(written)];
    return { read: async () => await Promise.resolve(chunks.shift()) };
}

// value: a host whose sudo answers the authorization with `given`, the giving back with `kept`, and every other run as
// done; and the start of the child of a plan, served in this process over it.
export function host(
    given: number,
    kept: number,
): { readonly mac: Recorded; readonly start: () => Promise<Child> } {
    const mac = new Recorded({
        '/usr/bin/sudo': (asked): Ran => {
            const args = asked.args ?? [];
            if (args.includes('-v')) {
                return { errors: '', exit: given, output: '' };
            }
            if (args.length === 1 && args[0] === '-k') {
                return { errors: '', exit: kept, output: '' };
            }
            return { errors: '', exit: 0, output: 'done' };
        },
    });
    return {
        mac,
        start: async () => {
            const toChild = pipe();
            const toEngine = pipe();
            const pipes = { input: toChild.reader, output: toEngine.writer };
            const served = (async (): Promise<undefined | { readonly error: unknown }> => {
                try {
                    await serveRoot(context, mac, pipes, undefined);
                    return undefined;
                } catch (error) {
                    return { error };
                } finally {
                    await toEngine.writer.close();
                    await toChild.writer.close();
                }
            })();
            return await Promise.resolve({
                in: toChild.writer,
                out: toEngine.reader,
                wait: async () => {
                    const ended = await served;
                    if (ended !== undefined) {
                        throw ended.error;
                    }
                },
            });
        },
    };
}

// value: a guest's own run, which keeps every line it is given and answers each as done.
export class GuestRun {
    readonly ran: (readonly string[])[] = [];

    run = async (_context: Context, argv: readonly string[]): Promise<Ran> => {
        this.ran.push([...argv]);
        return await Promise.resolve({ errors: '', exit: 0, output: 'done' });
    };
}
