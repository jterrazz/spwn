// value: the sessions of the terminals of this computer, as the system brick reads them: the one this process runs
// in, none outside a terminal, and whether the session of an id still runs.
export type Sessions = {
    readonly alive: (id: number) => Promise<boolean>;
    readonly here: () => Promise<{ readonly device: bigint; readonly id: number } | undefined>;
};

// value: how the name of a terminal is written from its session: the id of the session, then the device of the
// terminal, so two terminals are two names, every process of one terminal is one, and a terminal opened again on a
// device another left is a new name.
const sessionName = /^s(?<id>[1-9]\d*)-t(?<device>0|[1-9]\d*)$/u;

// invariant: the name `use` keeps a terminal's machine under: the one the configuration gives, else the one read from
// the session of the terminal the command runs in; none, empty, for a command that runs in no terminal, which has no
// `use` and runs on This Mac.
export async function named(given: string, sessions: Sessions): Promise<string> {
    if (given !== '') {
        return given;
    }
    const session = await sessions.here();
    return session === undefined ? '' : `s${String(session.id)}-t${String(session.device)}`;
}

// invariant: a name read from a session is gone once that session is; a name the configuration gave, or any other, is
// never gone, since nothing says when its terminal ends.
export function gone(sessions: Sessions): (name: string) => Promise<boolean> {
    return async (name) => {
        const id = sessionName.exec(name)?.groups?.id;
        return id === undefined ? false : !(await sessions.alive(Number(id)));
    };
}
