import type { Dialled } from '@spwn/core/kernel/command/lines';

// value: how long the Mac may say nothing of a call before this machine holds it for gone, in milliseconds. It says it
// is alive every five seconds while a call runs (`apps/engine/door.ts`).
export const silence = 20_000;

// value: a dial that gives up on a side which says nothing, and whether the last one opened said nothing at all.
export type Patient = {
    readonly dial: (path: string) => Promise<Dialled>;
    readonly unheard: () => boolean;
};

// invariant: the socket of a door outlives its connection to the Mac, and a dial of it then opens and reaches nobody:
// a connection silent for `most` is closed and ends as a lost one, never waited for.
export function patient(dial: Patient['dial'], most = silence): Patient {
    let unheard = false;
    const heard = async (connection: Dialled): Promise<Uint8Array | undefined> => {
        const { promise, reject } = Promise.withResolvers<never>();
        const timer = setTimeout(() => {
            reject(new Error('the Mac says nothing more'));
            connection.close();
        }, most);
        try {
            const chunk = await Promise.race([connection.read(), promise]);
            unheard &&= chunk === undefined;
            return chunk;
        } finally {
            clearTimeout(timer);
        }
    };
    return {
        dial: async (path) => {
            unheard = true;
            const connection = await dial(path);
            return { ...connection, read: async () => await heard(connection) };
        },
        unheard: () => unheard,
    };
}
