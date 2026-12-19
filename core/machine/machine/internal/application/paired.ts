import type { Context } from '../../../../kernel/confirmation/context.ts';
import { from } from '../../../../kernel/failure/mode.ts';
import type { Macs } from './macs.ts';

// value: what the engine knows of the paired Macs: whether its book holds one under a name, the owner's notices, and
// the folder of the program's state.
export type Book = {
    readonly paired: (context: Context, name: string) => Promise<boolean>;
    readonly state: string;
    readonly tell: (title: string, body: string) => void;
};

// value: how long a told wake waits before it looks again, and how long it looks, in milliseconds.
const lookEvery = 10_000;
const lookWithin = 60 * 60 * 1000;

// invariant: a told wake that fails is told the owner, never lost; its watch is held until it settles.
async function heard(watch: Promise<void>, tell: Book['tell'], settled: () => void): Promise<void> {
    try {
        await watch;
    } catch (error) {
        tell('A wake was not watched to its end', from(error).message);
    } finally {
        settled();
    }
}

async function looked(context: Context): Promise<boolean> {
    return await new Promise<boolean>((resolve) => {
        const timer = setTimeout(() => {
            resolve(true);
        }, lookEvery);
        context.signal.addEventListener(
            'abort',
            () => {
                clearTimeout(timer);
                resolve(false);
            },
            { once: true },
        );
    });
}

// invariant: a paired Mac is the one this Mac's book holds under the name; the link names no address of a paired Mac
// yet, nor its hardware address, nor whether its engine answers, so an unlock and a wake are refused as unaddressed,
// and a told wake tells nothing, until the link's door opens on the network. A told wake tells through the engine's
// notices; its pre-boot known hosts lie in the folder of the program's state.
export function pairedMacs(book: Book): Macs {
    const watching = new Map<Promise<void>, Promise<void>>();
    return {
        answers: async () => await Promise.resolve(false),
        held: (watch) => {
            watching.set(
                watch,
                heard(watch, book.tell, () => {
                    watching.delete(watch);
                }),
            );
        },
        known: `${book.state}/ssh`,
        look: looked,
        mac: async (context, name) =>
            (await book.paired(context, name)) ? { address: '', hardware: '' } : undefined,
        send: undefined,
        tell: book.tell,
        within: lookWithin,
    };
}
