import type { Given } from './guarded.ts';
import type { Inward } from './inward.ts';

// value: the time of a connection nothing was written to yet.
async function free(): Promise<void> {
    await Promise.resolve();
}

// value: a connection made in a guest, what is written to it paid out of the share of the connection that carries it.
// invariant: whoever waits for it to drain waits for that time too, and for nothing once it is closed.
export function paid(
    connection: Inward,
    { carries, spends }: Given,
): Inward & Pick<Given, 'carries'> {
    const over = Promise.withResolvers<undefined>();
    let bought = free;
    return {
        ...connection,
        carries,
        close: () => {
            over.resolve(undefined);
            connection.close();
        },
        drained: async () => {
            await connection.drained();
            await Promise.race([bought(), over.promise]);
        },
        write: (bytes) => {
            bought = spends(() => {
                connection.write(bytes);
            });
        },
    };
}
