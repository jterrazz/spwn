import type { Handler } from '../../../../kernel/call/call.ts';
import { serve } from '../../../../kernel/command/wire.ts';
import { background } from '../../../../kernel/confirmation/context.ts';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// value: one line a face asks, served by these handlers as the engine serves a connection that writes it and nothing
// more: its target placed and its word judged by the wire; answered as the line the engine writes.
export async function servedLine(
    handlers: readonly Handler[],
    asked: Readonly<Record<string, unknown>>,
): Promise<string> {
    let read = false;
    let written = '';
    await serve(
        background(),
        {
            read: async () => {
                const first = read ? undefined : encoder.encode(`${JSON.stringify(asked)}\n`);
                read = true;
                return await Promise.resolve(first);
            },
            write: (bytes) => {
                written += decoder.decode(bytes);
            },
        },
        handlers,
    );
    return written.trim();
}
