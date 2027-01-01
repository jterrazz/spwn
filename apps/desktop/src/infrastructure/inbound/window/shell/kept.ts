import type { Documents } from '../../../../application/gateway/documents.ts';
import type { Active } from './draft-window.tsx';
import type { Saved } from './drafts.ts';
import { problem, record, restoreDrafts } from './drafts.ts';

// value: where this app keeps drafts on this Mac: the saved ones, and the one left open.
const SAVED = 'spwn-machinefiles-v1';
const OPEN = 'spwn-machinefile-open-v1';
// value: what was found there and could not be read, left as it was.
const ASIDE = 'spwn-machinefiles-unread-v1';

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

/** Tells the saved drafts again each time another window of this app changes them. */
export function savedElsewhere(heard: () => void): () => void {
    const told = ({ key }: StorageEvent) => {
        if (key === SAVED) {
            heard();
        }
    };
    globalThis.addEventListener('storage', told);
    return () => {
        globalThis.removeEventListener('storage', told);
    };
}

// invariant: drafts nobody can read are copied aside before the next saving writes over them.
/** The drafts kept on this Mac, and whether some of them could not be read. */
export function savedKept(documents: Documents): {
    readonly saved: Saved;
    readonly unread: boolean;
} {
    let text = '{}';
    try {
        text = localStorage.getItem(SAVED) ?? text;
        const saved = restoreDrafts(text, documents);
        const held: unknown = JSON.parse(text);
        if (record(held) && Object.keys(held).length === Object.keys(saved).length) {
            return { saved, unread: false };
        }
        written(ASIDE, text);
        return { saved, unread: true };
    } catch {
        written(ASIDE, text);
        return { saved: {}, unread: true };
    }
}

/** Keeps the draft left open, and says whether all of it is. */
export function keepOpen({ buffer, doc, kept, key, name, trace }: Active): boolean {
    // invariant: a draft that no reader would take back leaves the last one that was kept in its place.
    return (
        problem(doc) === '' &&
        written(OPEN, JSON.stringify({ buffer, file: { doc, origin: key, ...trace }, kept, name }))
    );
}

/** Nothing is left open any more. */
export function closeOpen(): void {
    try {
        localStorage.removeItem(OPEN);
    } catch {
        // value: what cannot be reached was not kept either.
    }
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
