import type { Documents } from '../../../../application/gateway/documents.ts';
import type { Active } from './draft-window.tsx';
import type { Saved } from './drafts.ts';
import { problem, record, restoreDrafts } from './drafts.ts';

// value: where this app keeps drafts on this Mac: the saved ones, and the one left open.
const SAVED = 'spwn-machinefiles-v1';
const OPEN = 'spwn-machinefile-open-v1';

function written(key: string, value: string): boolean {
    try {
        localStorage.setItem(key, value);
        return true;
    } catch {
        return false;
    }
}

/** Whether a draft says anything its saved copy, or the file it started from, does not. */
export function dirty(
    { buffer, doc, key, name, sourceFile, started, trace }: Active,
    saved: Saved,
    documents: Documents,
): boolean {
    const file = Object.hasOwn(saved, name) ? saved[name] : undefined;
    return (
        buffer !== null ||
        !documents.same(doc, file?.doc ?? sourceFile) ||
        (trace.source !== undefined && trace.source !== (file?.source ?? trace.baseline)) ||
        (started && !file && name !== `${key}-custom`)
    );
}

/** Keeps the saved drafts, and says whether they are. */
export const keepSaved = (saved: Saved): boolean => written(SAVED, JSON.stringify(saved));

/** The drafts kept on this Mac; what cannot be read is left out. */
export function savedKept(documents: Documents): Saved {
    try {
        return restoreDrafts(localStorage.getItem(SAVED) ?? '{}', documents);
    } catch {
        return {};
    }
}

/** Keeps the draft left open while it holds unsaved work, and says whether nothing of it would be lost. */
export function keepOpen(active: Active, saved: Saved, documents: Documents): boolean {
    if (!active.started || !dirty(active, saved, documents)) {
        localStorage.removeItem(OPEN);
        return true;
    }
    const { buffer, doc, kept, key, name, trace } = active;
    // invariant: a draft that no reader would take back leaves the last one that was kept in its place.
    return (
        problem(doc) === '' &&
        written(OPEN, JSON.stringify({ buffer, file: { doc, origin: key, ...trace }, kept, name }))
    );
}

/** The draft left open when this app last quit, if it can still be read. */
export function openKept(
    documents: Documents,
): (Pick<Active, 'buffer' | 'kept' | 'name'> & { readonly file: Saved[string] }) | undefined {
    try {
        const held: unknown = JSON.parse(localStorage.getItem(OPEN) ?? 'null');
        if (!record(held) || typeof held.name !== 'string') {
            return undefined;
        }
        const { file } = restoreDrafts(JSON.stringify({ file: held.file }), documents);
        return file === undefined
            ? undefined
            : {
                  buffer: typeof held.buffer === 'string' ? held.buffer : null,
                  file,
                  kept: typeof held.kept === 'string' ? held.kept : undefined,
                  name: held.name,
              };
    } catch {
        return undefined;
    }
}
