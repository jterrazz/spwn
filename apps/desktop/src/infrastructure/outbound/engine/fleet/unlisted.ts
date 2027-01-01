import type { Unlisted } from '../../../../application/fleet/gateway.ts';
import { everyOf, isObject, textOf } from './asked.ts';

// value: how the engine says that the clone of a shared source is no longer at the commit it recorded
// value: (packages/primitives/library/contract/modes.ts, `cloneMoved`).
const MOVED = /^library\.clone-moved: (?<name>\S+)$/u;

// value: the source whose clone moved, when that is why something was not read.
export const movedIn = (said: string | undefined): string | undefined =>
    MOVED.exec(said ?? '')?.groups?.name;

// value: the shared sources `library.list` could not read, each with whether an update is what repairs it. A folder of
// value: this Mac says why itself (`folders.ts`).
export function unlistedOf(answer: unknown): readonly Unlisted[] | undefined {
    return everyOf(isObject(answer) ? answer.sources : undefined, (one) => {
        const [name, unread] = [textOf(one, 'source'), textOf(one, 'unread')];
        return name === undefined
            ? undefined
            : unread === undefined || textOf(one, 'path') !== undefined
              ? []
              : [{ moved: movedIn(unread) !== undefined, name }];
    })?.flat();
}
