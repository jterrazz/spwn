import type { Local, System } from '@spwn/core/engine/system/contract';

// value: the home of the account as the engine is handed it: its path, and the files below it, through the door.
export type Home = { readonly files: () => ReturnType<Local['files']>; readonly path: string };

// invariant: the files of the home are reached through the system the engine opens at its start, opened for its folder
// of state, which judges every folder from the home down, when they are first asked and once: every read after goes
// through the same door. A system that refuses to open fails that read with its sentence, and the next read asks it
// again.
export function homeOf(system: Pick<System, 'opened'>, state: string, path: string): Home {
    let door: Promise<Local> | undefined;
    const opened = async (): Promise<Local> => {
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
