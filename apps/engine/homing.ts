import type { Local } from '@spwn/core/engine/system/contract';
import { dirname } from 'node:path';

// value: the home of the account as the engine is handed it: its path, the files below it, and the files below the
// folder that holds it, which an uninstall reads to tell whether the home is itself a link, both through the door.
export type Home = {
    readonly files: () => ReturnType<Local['files']>;
    readonly parent: () => ReturnType<Local['files']>;
    readonly path: string;
};

// value: what the home needs of the system the engine opens: its opening for a folder of state in a home, and of what
// it opens, the files below a folder alone.
export type Opens = {
    readonly opened: (
        state: string,
        home: string,
    ) => Promise<{ readonly local: Pick<Local, 'files'> } | { readonly refused: string }>;
};

// invariant: the system is opened once for the engine and its home alike: the engine's start and the home's first read
// share one opening, keyed by the folder of state and the home, so the door is loaded once. An opening that refused is
// not kept: the next asks the system again.
export function openedOnce<Told extends object>(
    opened: (state: string, home: string) => Promise<Told>,
): (state: string, home: string) => Promise<Told> {
    const openings = new Map<string, Promise<Told>>();
    return async (state, home) => {
        const key = JSON.stringify([state, home]);
        const opening = openings.get(key) ?? opened(state, home);
        openings.set(key, opening);
        const told = await opening;
        if ('refused' in told) {
            openings.delete(key);
        }
        return told;
    };
}

// invariant: the files of the home, and of the folder that holds it, are reached through the system the engine opens at its start, opened for its folder
// of state, which judges every folder from the home down, when they are first asked and once: every read after goes
// through the same door. A system that refuses to open fails that read with its sentence, and the next read asks it
// again.
export function homeOf(system: Opens, state: string, path: string): Home {
    let door: Promise<Pick<Local, 'files'>> | undefined;
    const opened = async (): Promise<Pick<Local, 'files'>> => {
        const told = await system.opened(state, path);
        if ('refused' in told) {
            door = undefined;
            throw new Error(told.refused);
        }
        return told.local;
    };
    return {
        files: async () => {
            door ??= opened();
            const local = await door;
            return await local.files(path);
        },
        parent: async () => {
            door ??= opened();
            const local = await door;
            return await local.files(dirname(path));
        },
        path,
    };
}
