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

// value: how long, in milliseconds, past the bound a proof still waits for a first tell no engine made yet, and how
// often it looks: an engine slow under a loaded bench is never read silent for it.
const tellBound = 5000;
const tellStep = 50;

// value: what one connection read back to a line, and whether the engine closed it within `bound` milliseconds; when
// nothing was told by then, the proof waits up to `tellBound` more for a first line, then leaves the connection itself.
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
        const { closed } = state;
        for (
            let waited = 0;
            !state.read.includes('\n') && !state.closed && waited < tellBound;
            waited += tellStep
        ) {
            await Bun.sleep(tellStep);
        }
        const told = { closed, read: state.read };
        socket.end();
        return told;
    } catch {
        return { closed: true, read: '' };
    }
}

// value: what an engine told on a watch's accepted line within `watchBound` milliseconds, and whether it closed it.
export type Held = { readonly closed: boolean; readonly read: string };

// value: each watch's accepted line asked of an engine, held `watchBound` milliseconds, with what it told by then.
export async function heldBy(
    path: string,
    lines: readonly string[],
): Promise<ReadonlyMap<string, Held>> {
    const told = new Map<string, Held>();
    for (const line of lines) {
        told.set(line, await heldOn(path, line, watchBound));
    }
    return told;
}

// value: the first line an engine told on a held line, its end left out; all it read when it told no whole line.
function firstTell(read: string): string {
    const end = read.indexOf('\n');
    return end === -1 ? read : read.slice(0, end);
}

// invariant: a watch's accepted line is never compared by its whole answer, which never ends: each engine must still
// hold it open at the bound, and the port's first tell must be the oracle's (a watch of the machines tells the list it
// watches at once); a later tell is never read, so a second one within the bound changes nothing; an engine that
// closes it within the bound is red, whatever it said.
export function heldAlike(
    oracle: ReadonlyMap<string, Held>,
    port: ReadonlyMap<string, Held>,
): readonly string[] {
    const within = `within ${String(watchBound)} ms`;
    return [...port].flatMap(([line, ours]) => {
        const theirs = oracle.get(line) ?? { closed: true, read: '' };
        if (theirs.closed || ours.closed) {
            return [
                ...(theirs.closed
                    ? [`the oracle closed the watch ${line} ${within}, where a watch holds open`]
                    : []),
                ...(ours.closed
                    ? [`the port closed the watch ${line} ${within}, where a watch holds open`]
                    : []),
            ];
        }
        const ourFirst = firstTell(ours.read);
        const theirFirst = firstTell(theirs.read);
        return ourFirst === theirFirst
            ? []
            : [
                  `the port told the watch ${line} ${JSON.stringify(ourFirst)} ${within}, where the oracle told ${JSON.stringify(theirFirst)}`,
              ];
    });
}

// value: the line every engine answers once it is open, which a proof waits on before it asks anything.
export const opening = '{"call":"engine.status","input":{}}';

// value: where an engine answers in a home, as `core/kernel/configuration/place` draws it.
export const socketIn = '.local/state/spwn-next/engine.sock';
