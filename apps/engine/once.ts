import type { Hold } from '@spwn/core/engine/system/contract';

// value: the stream the process is held by, taken once for every run of the engine in this process: each run is
// handed a hold that ends with the stream, or when that run lets it go, which lets go of nothing but itself.
export function heldOnce(held: () => Hold): () => Hold {
    let taken: Hold | undefined;
    return () => {
        taken ??= held();
        const stream = taken;
        const { promise, resolve } = Promise.withResolvers<undefined>();
        return {
            ended: Promise.race([stream.ended, promise]),
            release: async () => {
                resolve(undefined);
                await Promise.resolve();
            },
        };
    };
}
