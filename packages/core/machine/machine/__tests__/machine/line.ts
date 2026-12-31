import { Moves } from '../../internal/application/moves.ts';

type Count = { readonly add: () => void; readonly reaches: (count: number) => Promise<void> };

// value: a count, and what ends once it reached a number.
function counted(): Count {
    const awaited = new Map<number, () => void>();
    let at = 0;
    return {
        add: () => {
            at += 1;
            awaited.get(at)?.();
        },
        reaches: async (count) => {
            const { promise, resolve } = Promise.withResolvers<undefined>();
            awaited.set(count, () => {
                resolve(undefined);
            });
            if (at >= count) {
                resolve(undefined);
            }
            await promise;
        },
    };
}

// value: the line of a proof, which counts the starts put in it and the looks they begin.
export class Line extends Moves {
    readonly stood = counted();
    readonly looks = counted();

    override queue(...waiter: Parameters<Moves['queue']>): () => void {
        const leave = super.queue(...waiter);
        this.stood.add();
        return leave;
    }

    override async changed(): Promise<void> {
        this.looks.add();
        await super.changed();
    }
}
