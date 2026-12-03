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

// value: how long, in milliseconds, a watch's accepted line is held before the proof leaves it.
export const watchBound = 500;

// value: what one connection read back to a line within `bound` milliseconds, and whether the engine closed it by then;
// the proof then leaves the connection itself.
export async function heldOn(
    path: string,
    asking: string,
    bound: number,
): Promise<{ readonly closed: boolean; readonly read: string }> {
    const decoder = new TextDecoder();
    const state = { closed: false, read: '' };
    try {
        const socket = await Bun.connect({
            socket: {
                close: () => {
                    state.closed = true;
                },
                data: (_socket, chunk) => {
                    state.read += decoder.decode(chunk);
                },
                error: () => {
                    state.closed = true;
                },
            },
            unix: path,
        });
        socket.write(`${asking}\n`);
        await Bun.sleep(bound);
        const told = { closed: state.closed, read: state.read };
        socket.end();
        return told;
    } catch {
        return { closed: true, read: '' };
    }
}

// invariant: a watch's accepted line is never compared by its answer, which never ends: it is asked of an engine, held
// `watchBound` milliseconds, and must still be open with nothing read. The expectation is silence, so a slow engine
// cannot turn it red; an engine that answers or closes within the bound is red, whatever it said.
export async function stillHeld(
    engine: string,
    path: string,
    lines: readonly string[],
): Promise<readonly string[]> {
    const differences: string[] = [];
    for (const line of lines) {
        const told = await heldOn(path, line, watchBound);
        if (told.closed || told.read !== '') {
            differences.push(
                `${engine} answered the watch ${line} within ${String(watchBound)} ms, where a watch holds open with nothing told: ${told.closed ? 'closed' : 'open'}, ${JSON.stringify(told.read)}`,
            );
        }
    }
    return differences;
}

// value: the line every engine answers once it is open, which a proof waits on before it asks anything.
export const opening = '{"call":"engine.status","input":{}}';

// value: where an engine answers in a home, as `core/kernel/configuration/place` draws it.
export const socketIn = '.local/state/spwn-next/engine.sock';
