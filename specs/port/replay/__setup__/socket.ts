// value: what one connection to a socket reads back to the line asked on it, until the engine closes it; nothing
// when no engine answers there.
export async function answerOn(path: string, asking: string): Promise<string> {
    const decoder = new TextDecoder();
    const ended = Promise.withResolvers<string>();
    let read = '';
    try {
        const socket = await Bun.connect({
            socket: {
                close: () => {
                    ended.resolve(read);
                },
                data: (_socket, chunk) => {
                    read += decoder.decode(chunk);
                },
                end: (one) => {
                    one.end();
                },
                error: () => {
                    ended.resolve(read);
                },
            },
            unix: path,
        });
        socket.write(`${asking}\n`);
    } catch {
        return '';
    }
    return await ended.promise;
}

// value: the line every engine answers once it is open, which a proof waits on before it asks anything.
export const opening = '{"call":"engine.status","input":{}}';

// value: where an engine answers in a home, as `core/kernel/configuration/place` draws it.
export const socketIn = '.local/state/spwn-next/engine.sock';
