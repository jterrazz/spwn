import type { Mac } from '@spwn/core/engine/engine';
import type { EnclaveDoor, Local } from '@spwn/core/engine/system/contract';

type Doors = Pick<Local, 'enclave' | 'files'>;

// value: what the device key needs of the system the engine opens: its opening for a folder of state in a home, and
// of what it opens, the door's acts on the enclave and the files below a folder.
export type Opens = {
    readonly opened: (
        state: string,
        home: string,
    ) => Promise<{ readonly local: Doors } | { readonly refused: string }>;
};

// value: the file of the folder of state that keeps the enclave's wrapping of this Mac's device key, the most bytes
// it is read at, and the mode it is made with: the owner's alone.
export const file = 'device.key';
const most = 8192;
const mode = 0o600;

// invariant: the enclave's acts and the file of the device key are the door's, reached through the system the engine
// opens at its start, opened for its folder of state when one is first asked, and once. The wrapping is kept in one
// file of the folder of state, made at 0600, read with no link followed and written whole over what was read, never
// over a file that changed since. A system that refuses to open fails that act with its sentence, and the next asks
// it again. No program is run.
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
        kept: {
            read: async (context) => {
                const below = await files();
                const read = await below.read(context, file, most);
                return read.seen.there ? read.bytes : undefined;
            },
            write: async (context, bytes) => {
                const below = await files();
                const { seen } = await below.read(context, file, most);
                await below.write(context, file, { data: bytes, mode, seen });
            },
        },
    };
}
