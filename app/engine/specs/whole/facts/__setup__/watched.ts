import type { Place } from '../../__setup__/homes.ts';

export type Message = { readonly came: number; readonly text: string };

// value: a watch of facts on a connection of its own, each line it is handed with the time it came at.
export async function watched(place: Place, want: readonly string[]) {
    const messages: Message[] = [];
    const decoder = new TextDecoder();
    let rest = '';
    const socket = await Bun.connect({
        socket: {
            data: (_socket, bytes) => {
                const lines = `${rest}${decoder.decode(bytes, { stream: true })}`.split('\n');
                rest = lines.pop() ?? '';
                const came = Date.now();
                messages.push(...lines.map((text) => ({ came, text })));
            },
        },
        unix: place.socket,
    });
    socket.write(`${JSON.stringify({ call: 'facts.watch', input: { want } })}\n`);
    return { left: () => socket.end(), messages };
}
