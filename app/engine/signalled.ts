import type { Local } from '@spwn/core/engine/system/contract';

// value: how many graces an end a signal asked may take, from the signal to the process's end, before the process ends
// at once: one for the calls it took, one for its parts, one for the answers it closed, and one to spare.
export const drainGraces = 4;

// invariant: SIGTERM and SIGINT end the run as the end of its stream does (Go `engine.go:184`): `end` is called, and
// the drain the run is handed then lets its parts go within the grace while the socket and the lock are still held. A
// second signal, or a drain that takes past `drainGraces` from the first, ends the process at once, the socket then
// the lock let go by the system with nothing awaited (`design/TEST-SYSTEM.md` 1.3: a graceful drain ends by `exit`).
// Once the drain ended, the signals are let go and the bound with them.
export function signalledEnd(
    local: Pick<Local, 'exit' | 'signalled' | 'wait'>,
    end: () => void,
    grace: number,
): (drain: () => Promise<void>) => Promise<void> {
    const over = new AbortController();
    const told = Promise.withResolvers<undefined>();
    let signalled = false;
    const unsignalled = local.signalled(() => {
        if (signalled) {
            local.exit(0);
        }
        signalled = true;
        told.resolve(undefined);
        end();
    });
    const bounded = (async (): Promise<void> => {
        await told.promise;
        await local.wait(grace * drainGraces, over.signal);
        if (!over.signal.aborted) {
            local.exit(0);
        }
    })();
    return async (drain) => {
        try {
            await Promise.race([drain(), bounded]);
        } finally {
            unsignalled();
            over.abort();
            told.resolve(undefined);
            await bounded;
        }
    };
}
