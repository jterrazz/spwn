import type { Kernel } from '../../../contract/kernel.ts';
import type { Child, Start } from '../../../contract/root.ts';

// value: what a stream says until it ends, read and let go, so a child that writes to it is never held on a full pipe.
async function drained(next: () => Promise<Uint8Array | undefined>): Promise<void> {
    let bytes = await next();
    while (bytes !== undefined) {
        bytes = await next();
    }
}

// invariant: the child of one plan is the program named by its words, from the root, started with nothing of the
// engine's environment, in a session of its own, so with no terminal, where every sudo it runs shares the one ticket
// the owner's answer gave; its question and its answers are on its two pipes; what it says on its stream of errors is
// read and let go. Its end is its exit: anything but 0, or a signal, says it could not give the rights back.
export function startOf(kernel: Kernel, argv: readonly string[]): Start {
    return async () => {
        const [program = '', ...args] = argv;
        const started = await kernel.spawn({
            args,
            environment: {},
            program,
            session: true,
            streams: 'piped',
        });
        if ('errno' in started) {
            throw new Error(`${program}: ${kernel.named(started.errno)}`);
        }
        const child = started.value;
        const errors = drained(child.errors);
        const given: Child = {
            in: {
                close: async () => {
                    await child.end();
                },
                write: async (bytes) => {
                    const told = await child.write(bytes);
                    if ('errno' in told) {
                        throw new Error(kernel.named(told.errno));
                    }
                },
            },
            out: { read: child.output },
            wait: async () => {
                const exit = await child.exited;
                await errors;
                await child.close();
                if ('signal' in exit) {
                    throw new Error(`signal: ${exit.signal}`);
                }
                if (exit.code !== 0) {
                    throw new Error(`exit status ${String(exit.code)}`);
                }
            },
        };
        return given;
    };
}
