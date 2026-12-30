import { here, unkept } from '@spwn/core/engine/engine/contract/use';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { held } from '@spwn/core/kernel/failure/failure';

import { UnnamedError } from '../gateway/unnamed.ts';
import type { Uses } from '../gateway/uses.ts';
import type { Composed } from './composed.ts';

// value: the word `use` takes for the machine a terminal used before.
export const back = '-';

// value: the choices a terminal with no name may have made, and what refuses it while there is one: each file named,
// so a person can remove it. Any refusal but a terminal with no name is thrown again.
async function left(uses: Uses, context: Context, error: unknown) {
    const why = held(error)?.unwrap();
    if (!(why instanceof UnnamedError)) {
        throw error;
    }
    const files = await uses.among(context, why.mine);
    return { files, known: why.known, refusal: unkept.because(files.join(', '), why) };
}

// invariant: a terminal with no name chose nothing when no choice kept may be its own, and is refused otherwise.
export async function heldBack(uses: Uses, context: Context, error: unknown): Promise<void> {
    const { files, refusal } = await left(uses, context, error);
    if (files.length > 0) {
        throw refusal;
    }
}

// invariant: `use -` and `use "This Mac"` bring a terminal with no name back to This Mac: the choices known to be its
// own are taken away, and it is told so. When they cannot be told from those of another terminal, none is taken away
// and each is named. Bare, `use` answers as a command does, and a machine named is refused: nothing could keep it.
export async function nameless(
    ports: Pick<Composed, 'header' | 'uses'>,
    context: Context,
    typed: string,
    error: unknown,
): Promise<void> {
    const { header, uses } = ports;
    if (uses === undefined) {
        throw error;
    }
    if (typed === '') {
        await heldBack(uses, context, error);
        return;
    }
    if (typed !== back && typed !== here) {
        throw error;
    }
    const { files, known, refusal } = await left(uses, context, error);
    if (!known && files.length > 0) {
        throw refusal;
    }
    for (const file of files) {
        await uses.forget(context, file);
    }
    header?.unnamed();
}
