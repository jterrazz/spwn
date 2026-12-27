import type { Held } from '@spwn/core/engine/system/contract';
import { FailureError } from '@spwn/core/kernel/failure/failure';

// value: the opening of the memory in the folder the engine holds, by the user it runs as, which answers what closes it.
export type Remember = (folder: Held, uid: number) => Promise<() => Promise<void>>;

async function closed(): Promise<void> {
    await Promise.resolve();
}

// invariant: the memory is opened once the engine holds its folder and its lock, or the start is refused: a failure
// the memory declared is told as it is, anything else in the sentence of the engine's place it is handed. With no
// memory to open, nothing is opened and nothing is closed.
export async function remembered(
    remember: Remember | undefined,
    where: { readonly folder: Held; readonly uid: number },
    unopened: (cause: string) => FailureError,
): Promise<(() => Promise<void>) | FailureError> {
    if (remember === undefined) {
        return closed;
    }
    try {
        return await remember(where.folder, where.uid);
    } catch (error) {
        return error instanceof FailureError ? error : unopened(String(error));
    }
}
