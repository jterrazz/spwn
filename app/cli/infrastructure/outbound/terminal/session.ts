import { UnnamedError } from '../../../application/gateway/unnamed.ts';

// value: the sessions of the terminals of this computer, as the system brick reads them: the one this process runs
// in, none outside a terminal, its numbers alone, whether the session of an id still runs, and this start of the
// computer.
export type Sessions = {
    readonly alive: (id: number) => Promise<boolean>;
    readonly booted: () => Promise<string>;
    readonly here: () => Promise<
        undefined | { readonly booted: string; readonly device: bigint; readonly id: number }
    >;
    readonly numbers: () => Promise<
        undefined | { readonly device: bigint; readonly id: number }
    >;
};

// value: how the name of a terminal is written from its session: the start of the computer, the id of the session, then
// the device of the terminal, so two terminals are two names, every process of one terminal is one, and a terminal
// opened again on a device another left, or under the numbers one had before a restart, is a new name. A name with no
// start was kept before names had one.
const sessionName = /^(?:b(?<start>[\da-f]+)-)?s(?<id>[1-9]\d*)-t(?<device>0|[1-9]\d*)$/u;

// value: how much of the word of a start a name holds: the name stays within what a terminal may be named by.
const startLength = 16;

// invariant: the name `use` keeps a terminal's machine under: the one the configuration gives, else the one read from
// the session of the terminal the command runs in; none, empty, for a command that runs in no terminal, which has no
// `use` and runs on This Mac.
export async function named(given: string, sessions: Sessions): Promise<string> {
    if (given !== '') {
        return given;
    }
    const session = await sessions.here();
    if (session === undefined) {
        return '';
    }
    const start = session.booted.slice(0, startLength);
    return `b${start}-s${String(session.id)}-t${String(session.device)}`;
}

// invariant: a terminal whose start is not said is known by its numbers: a choice kept under them, at any start, is its
// own or one of a terminal that ended with the start before. With no numbers either, any choice kept by a session may
// be its own, and none is known to be. A name the configuration gave is never its own.
export async function unnamed(cause: unknown, sessions: Sessions): Promise<UnnamedError> {
    let numbers: Awaited<ReturnType<Sessions['numbers']>>;
    try {
        numbers = await sessions.numbers();
    } catch {
        numbers = undefined;
    }
    return new UnnamedError(cause, {
        known: numbers !== undefined,
        mine: (name) => {
            const session = sessionName.exec(name)?.groups;
            return (
                session !== undefined &&
                (numbers === undefined ||
                    (session.id === String(numbers.id) &&
                        session.device === String(numbers.device)))
            );
        },
    });
}

// invariant: a name read from a session is gone once that session is, and once the computer started again; a name the
// configuration gave, or any other, is never gone, since nothing says when its terminal ends.
export function gone(sessions: Sessions): (name: string) => Promise<boolean> {
    return async (name) => {
        const session = sessionName.exec(name)?.groups;
        if (session === undefined) {
            return false;
        }
        const now = await sessions.booted();
        const ofNow = session.start === now.slice(0, startLength);
        return !ofNow || !(await sessions.alive(Number(session.id)));
    };
}
