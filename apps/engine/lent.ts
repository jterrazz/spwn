import { besideOn } from '@spwn/core/kernel/call/beside';
import type { Beside } from '@spwn/core/kernel/call/beside';
import { steppingOn } from '@spwn/core/kernel/call/stepping';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import { word } from './held.ts';
import type { Given } from './held.ts';
import { exclusive, guest, shared, steps, turn } from './keys.ts';
import type { Key } from './keys.ts';

// value: what runs a part of an act while keys of its own are lent to the others, then taken back, within the wait of the
// act when `bounded`: an act that wrote nothing yet is refused rather than left waiting.
export type Lend = <T>(
    lent: readonly Key[],
    part: () => Promise<T>,
    bounded?: boolean,
) => Promise<T>;

// value: the act that lends: its name, its input and the keys it holds.
export type Lending = {
    readonly input: Given;
    readonly keys: readonly Key[];
    readonly name: string;
};

// value: one loan of the turn by one act: how many parts run on it, whether it still runs, and when it was taken back.
type Loan = {
    readonly back: Promise<unknown>;
    readonly done: () => void;
    open: boolean;
    parts: number;
};

// invariant: a part that failed is taken back from as one that ended, since the act goes on from it.
async function settled<T>(
    lend: Lend,
    lent: readonly Key[],
    part: () => Promise<T>,
    bounded = false,
): Promise<T> {
    const [ended] = await lend(lent, async () => await Promise.allSettled([part()]), bounded);
    if (ended.status === 'rejected') {
        throw ended.reason;
    }
    return ended.value;
}

// invariant: while the new copy of an image is fetched or built, the image it will replace is lent, so machines are
// still made from it. The update takes it back before it swaps the two. An act on the shared sources lends the turn and
// the steps while git reaches the network, and lays no file before it holds both again. An act that shares the steps
// lends the turn while its guest is started, stopped, read or runs a command, and takes it back before it reads or
// writes what another act writes; it keeps its guest throughout. A start that waits for room lends the steps too, so any
// act on another machine goes on meanwhile. Every other act keeps its keys to its end.
export function lending(context: Context, lend: Lend, { input, keys, name }: Lending): Context {
    const turned = keys.some((key) => key.name === turn);
    if (turned && keys.some((key) => key.name === steps && key.shared)) {
        const waits = name === 'machines.start' && [input.wait, input.last].includes('true');
        const lent = [exclusive(turn), shared(steps)];
        const room = async <T>(part: () => Promise<T>) => await settled(lend, lent, part);
        return steppingOn(waits ? besideOn(context, room) : context, stepping(lend));
    }
    if (turned && (name === 'sources.add' || name === 'sources.update')) {
        const lent = [exclusive(turn), exclusive(steps)];
        return besideOn(context, async (part) => await settled(lend, lent, part, true));
    }
    const image = word(input, 'image');
    if (name !== 'images.update' || image === '') {
        return context;
    }
    const lent = [exclusive(guest(image))];
    return besideOn(context, async (part) => await lend(lent, part));
}

// invariant: the turn is lent once at a time: a part begun while another of the same act runs joins that loan, and none
// goes on before the turn is taken back, since what comes after a part reads and writes what other acts do. A part
// begun while the turn is being taken back waits for it, then lends it again.
export function stepping(lend: Lend): Beside {
    const running: { loan: Loan | undefined } = { loan: undefined };
    const begun = (): Loan => {
        const { promise, resolve } = Promise.withResolvers<undefined>();
        const lentOnce = async (): Promise<void> => {
            try {
                await lend([exclusive(turn)], async () => {
                    await promise;
                });
            } finally {
                running.loan = undefined;
            }
        };
        const loan: Loan = {
            back: lentOnce(),
            done: () => {
                resolve(undefined);
            },
            open: true,
            parts: 0,
        };
        return loan;
    };
    return async (part) => {
        while (running.loan?.open === false) {
            await running.loan.back;
        }
        running.loan ??= begun();
        const { loan } = running;
        loan.parts += 1;
        try {
            return await part();
        } finally {
            loan.parts -= 1;
            if (loan.parts === 0) {
                loan.open = false;
                loan.done();
            }
            await loan.back;
        }
    };
}
