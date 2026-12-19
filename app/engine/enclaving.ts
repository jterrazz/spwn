import { keptIn } from '@spwn/core/engine/engine';
import type { Mac, Standing } from '@spwn/core/engine/engine';
import type { EnclaveDoor, Local } from '@spwn/core/engine/system/contract';

type Doors = Pick<Local, 'enclave' | 'files' | 'held' | 'uid'>;

// value: what the device key needs of the system the engine opens: its opening for a folder of state in a home, and
// of what it opens, the door's acts on the enclave, the files below a folder, the folder of state held with what
// stands in it, and the user the engine runs as.
export type Opens = {
    readonly opened: (
        state: string,
        home: string,
    ) => Promise<{ readonly local: Doors } | { readonly refused: string }>;
};

// invariant: the enclave's acts and the file of the device key are the door's, reached through the system the engine
// opens at its start, opened for its folder of state when one is first asked, and once; the file is kept as
// `keptIn` keeps it. A system that refuses to open fails that act with its sentence, and the next asks it again. No
// program is run.
export function enclaveOf(
    system: Opens,
    state: string,
    home: string,
): Pick<Mac, 'enclave' | 'kept'> {
    let door: Promise<Doors> | undefined;
    const opened = async (): Promise<Doors> => {
        const told = await system.opened(state, home);
        if ('refused' in told) {
            door = undefined;
            throw new Error(told.refused);
        }
        return told.local;
    };
    const acts = async (): Promise<EnclaveDoor> => {
        door ??= opened();
        const local = await door;
        return local.enclave;
    };
    const files = async (): ReturnType<Local['files']> => {
        door ??= opened();
        const local = await door;
        return await local.files(state);
    };
    const standing = async (name: string): Promise<Standing> => {
        door ??= opened();
        const local = await door;
        const folder = await local.held(state);
        if (typeof folder === 'string') {
            throw new TypeError(folder);
        }
        try {
            return { owner: local.uid, stat: await folder.stat(name) };
        } finally {
            await folder.close();
        }
    };
    return {
        enclave: {
            ask: async (reason) => {
                const enclave = await acts();
                return await enclave.ask(reason);
            },
            create: async () => {
                const enclave = await acts();
                return await enclave.create();
            },
            public: async (wrapping) => {
                const enclave = await acts();
                return await enclave.public(wrapping);
            },
            sign: async (wrapping, message) => {
                const enclave = await acts();
                return await enclave.sign(wrapping, message);
            },
        },
        kept: keptIn(files, standing),
    };
}
