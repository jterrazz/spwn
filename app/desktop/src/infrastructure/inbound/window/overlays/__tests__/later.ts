import { lined } from '../../../../outbound/engine/fleet/__tests__/bench.ts';
import type { Lined } from '../../../../outbound/engine/fleet/__tests__/bench.ts';
import type { Transport } from '../../../../outbound/engine/watched.ts';

// invariant: a real engine answers from another process. Each line returns in a later task, after a small delay that
// invariant: varies, and only the lines of one call keep their order.
export function later(transport: Transport, seed = 1): Lined {
    let turn = seed;
    const wait = async (): Promise<void> => {
        turn = (turn * 7 + 3) % 11;
        const { promise, resolve } = Promise.withResolvers<undefined>();
        setTimeout(resolve, turn);
        await promise;
    };
    return lined((call, input, tell, word) => {
        let closed = false;
        let last = Promise.resolve();
        const said = async (before: Promise<void>, heard: Parameters<typeof tell>[0]) => {
            await Promise.all([before, wait()]);
            if (!closed) {
                tell(heard);
            }
        };
        const stop = transport(
            call,
            input,
            (heard) => {
                last = said(last, heard);
            },
            word,
        );
        return () => {
            closed = true;
            stop();
        };
    });
}
