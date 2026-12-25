import { PLANNED } from '../../../../application/fleet/commands.ts';
import type { Ran } from '../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../application/fleet/model.ts';
import { CHANGED } from '../../../../application/fleet/replanned.ts';
import { text } from '../../../../application/fleet/viewed.ts';
import type { Failure } from '../watched.ts';
import { plainWords } from '../worded.ts';
import refusals from './refusals.generated.json' with { type: 'json' };

// value: the size of the disk a doubt says would go, when the engine read it.
function diskOf(subject = ''): { readonly disk?: number } {
    const size = /with its disk of (?<gb>[\d.]+) GB/u.exec(subject)?.groups?.gb;
    return size === undefined ? {} : { disk: Number(size) };
}

const NOTHING: Readonly<Record<string, string>> = {
    'images.delete': 'Nothing was deleted',
    'images.update': 'Nothing changed',
    'machines.delete': 'Nothing was deleted',
};

const markOf = ({ seen = '' }: Failure) => (seen === '' ? {} : { mark: seen });

// invariant: the doubt of an act is asked again as long as its refusal has a mark to answer it, whatever was typed
// invariant: before. With none, the engine's own words are kept whole, for the way out they name is the one that works.
function doubtOf({ shown }: Call, name: string, failure: Failure): Ran {
    const mark = markOf(failure);
    if (!('mark' in mark)) {
        const { repair, subject, when } = failure;
        const next = repair === undefined ? '' : ` To go on: ${plainWords(repair)}.`;
        const why = plainWords(subject ?? '');
        return { kind: 'refused', said: `${why === '' ? when : why}.${next}` };
    }
    return {
        again: {
            ...(shown?.doubt && { changed: true }),
            ...diskOf(failure.subject),
            doubt: true,
            ...mark,
        },
        kind: 'refused',
        said: `Spwn cannot be sure it made ${name}.`,
    };
}

// value: how the engine says that what an act showed changed, a device's book in a word of its own.
const CHANGES: ReadonlySet<string> = new Set([refusals.changed, refusals.deviceChanged]);

// value: an act refused for what its machine or its image is now: asked again when a name typed for it can pass, with
// value: the mark of that refusal; or what to do when none can.
export function reaskedOf(call: Call, failure: Failure): Ran | undefined {
    if ((PLANNED.has(call.name) || call.marks !== undefined) && CHANGES.has(failure.code)) {
        return { again: { changed: true }, kind: 'refused', said: CHANGED };
    }
    const nothing = NOTHING[call.name];
    if (nothing === undefined) {
        return undefined;
    }
    const target = call.inputs.image === undefined ? text(call, 'name') : text(call, 'image');
    const name = call.shown?.name ?? target;
    switch (failure.code) {
        case refusals.changed:
        case refusals.mismatch: {
            return {
                again: { changed: true, ...markOf(failure) },
                kind: 'refused',
                said: `${name} changed since you were asked. ${nothing}.`,
            };
        }
        case refusals.doubtful:
        case refusals.unproved: {
            return doubtOf(call, name, failure);
        }
        case refusals.strange: {
            return {
                kind: 'refused',
                said: `${nothing}: Spwn did not make what is now in the place of ${name}. Rename or delete it with Tart.`,
            };
        }
        default: {
            return undefined;
        }
    }
}
