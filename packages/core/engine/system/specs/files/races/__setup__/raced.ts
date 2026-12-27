import { createSystem } from '../../../../composition.ts';
import type { Files } from '../../../../contract/files.ts';
import type { Door, Kernel } from '../../../../contract/kernel.ts';
import { Disk } from '../../__setup__/disk.ts';
import type { Ground } from '../../__setup__/disk.ts';

// value: what another does on the ground the moment the door is asked a verb: told the verb, the name it is handed and
// its flags, before the verb runs.
export type Hook = (
    verb: 'fstatat' | 'mkdirat' | 'openat' | 'renameat',
    name: string,
    flags: number,
) => Promise<void>;

function interposed(door: Door, hook: Hook): Door {
    return {
        ...door,
        fstatat: async (dir, path, flags) => {
            await hook('fstatat', path, flags);
            return await door.fstatat(dir, path, flags);
        },
        mkdirat: async (dir, name, mode) => {
            await hook('mkdirat', name, 0);
            return await door.mkdirat(dir, name, mode);
        },
        openat: async (dir, name, flags, mode) => {
            await hook('openat', name, flags);
            return await door.openat(dir, name, flags, mode);
        },
        renameat: async (dir, from, to, flags) => {
            await hook('renameat', from, flags);
            return await door.renameat(dir, from, to, flags);
        },
    };
}

// value: the files of a fresh home of the ground, reached through a door whose verbs another acts between, and the
// disk the home is read back by.
export async function raced(ground: Ground, hook: Hook): Promise<readonly [Files, Disk]> {
    const state = await ground.folder('state-');
    const root = await ground.folder('home-');
    const kernel: Kernel = {
        ...ground.kernel,
        boot: {
            ...ground.kernel.boot,
            load: async (fd, path) => {
                const told = await ground.kernel.boot.load(fd, path);
                return 'door' in told ? { door: interposed(told.door, hook) } : told;
            },
        },
    };
    const opened = await createSystem(kernel).opened(state, state.slice(0, state.lastIndexOf('/')));
    if ('refused' in opened) {
        throw new Error(opened.refused);
    }
    return [await opened.local.files(root), new Disk(ground, root)];
}

// value: a hook that acts once, the first time its verb is asked a name that matches.
export function once(
    verb: Parameters<Hook>[0],
    matches: (name: string, flags: number) => boolean,
    act: (name: string) => Promise<void>,
): Hook {
    let done = false;
    return async (asked, name, flags) => {
        if (!done && asked === verb && matches(name, flags)) {
            done = true;
            await act(name);
        }
    };
}
