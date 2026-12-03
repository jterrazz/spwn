import type { Local } from '@spwn/core/engine/system/contract';

// value: the home of the account as the engine is handed it: its path, and the files below it, through the door.
export type Home = { readonly files: () => ReturnType<Local['files']>; readonly path: string };

// value: what the home needs of the system the engine opens: its opening for a folder of state in a home, and of what
// it opens, the files below a folder alone.
export type Opens = {
    readonly opened: (
        state: string,
        home: string,
    ) => Promise<{ readonly local: Pick<Local, 'files'> } | { readonly refused: string }>;
};

// invariant: the files of the home are reached through the system the engine opens at its start, opened for its folder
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
        path,
    };
}
