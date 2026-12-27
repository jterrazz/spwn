import type { Hold } from '@spwn/core/engine/system/contract';

// value: no stream to be held by: its end comes only with its letting go.
export function unheld(): Hold {
    const { promise, resolve } = Promise.withResolvers<undefined>();
    return {
        ended: promise,
        release: async () => {
            resolve(undefined);
            await promise;
        },
    };
}

// value: the end of the engine once the stream it is held by ends, whichever way.
export async function watched(holder: Hold, end: () => void): Promise<void> {
    await holder.ended;
    end();
}
