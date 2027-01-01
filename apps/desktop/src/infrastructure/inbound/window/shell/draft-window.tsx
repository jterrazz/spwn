import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { Dispatch, ReactNode, SetStateAction } from 'react';

import type { Documents } from '../../../../application/gateway/documents.ts';
import { parseDraft } from './drafts.ts';
import type { List, Machinefile, Saved } from './drafts.ts';
import {
    closeOpen,
    dirty,
    keepOpen,
    keepSaved,
    openKept,
    savedElsewhere,
    savedKept,
} from './kept.ts';
import { catalogueOf } from './templates.ts';
import type { Catalogue } from './templates.ts';

export type Trace = { baseline?: string; source?: string; fileName?: string };
export type Active = {
    key: string;
    name: string;
    doc: Machinefile;
    trace: Trace;
    sourceFile: Machinefile;
    buffer: null | string;
    // value: the name this draft is saved under, when it is.
    kept: string | undefined;
    started: boolean;
};

type Book = {
    documents: Documents;
    catalogue: Catalogue;
    active: Active;
    change: Dispatch<SetStateAction<Active>>;
    saved: Saved;
    // value: changes the saved drafts, and says whether this Mac kept the change.
    store: (to: (now: Saved) => Saved) => boolean;
    // value: whether quitting now would lose nothing of the open draft.
    isKept: boolean;
    // value: whether drafts were found on this Mac that could not be read.
    unread: boolean;
};

const Given = createContext<Book | undefined>(undefined);

export function original(catalogue: Catalogue, key: string): Machinefile {
    if (Object.hasOwn(catalogue.machinefiles, key) && catalogue.machinefiles[key]) {
        return catalogue.machinefiles[key];
    }
    return {
        kind: 'machinefile',
        summary: 'A clean machine.',
        image: '@spwn/ubuntu-24.04',
        size: { cpus: 2, memory: '4G', disk: '32G' },
    };
}

export function opening(
    book: Pick<Book, 'catalogue' | 'documents' | 'saved'>,
    { key, name, doc }: Pick<Active, 'doc' | 'key' | 'name'>,
    from: Trace = {},
): Active {
    const trace: Trace = {};
    if (from.source !== undefined) {
        trace.source = from.source;
    }
    if (from.fileName !== undefined) {
        trace.fileName = from.fileName;
    }
    if (from.baseline !== undefined) {
        trace.baseline = from.baseline;
    }
    const sourceFile =
        from.baseline === undefined
            ? original(book.catalogue, key)
            : parseDraft(from.baseline, book.documents);
    return {
        key,
        name,
        doc: structuredClone(doc),
        trace,
        sourceFile,
        buffer: null,
        kept: Object.hasOwn(book.saved, name) && book.saved[name] === from ? name : undefined,
        started: true,
    };
}

// value: the draft the editor opens on before anybody starts one.
export const unstarted = (book: Pick<Book, 'catalogue' | 'documents' | 'saved'>): Active => ({
    ...opening(book, {
        key: 'developer',
        name: 'developer-custom',
        doc: original(book.catalogue, 'developer'),
    }),
    started: false,
});

function reopened(book: Pick<Book, 'catalogue' | 'documents' | 'saved'>): Active {
    const left = openKept(book.documents);
    if (left === undefined) {
        return unstarted(book);
    }
    const { buffer, file, kept, name } = left;
    return { ...opening(book, { key: file.origin, name, doc: file.doc }, file), buffer, kept };
}

// invariant: two windows share the saved drafts: each hears the other's changes, and changes what it last heard.
function useSaved(documents: Documents): Pick<Book, 'saved' | 'store' | 'unread'> {
    const [held, hold] = useState(() => savedKept(documents));
    const latest = useRef(held);
    useEffect(
        () =>
            savedElsewhere(() => {
                latest.current = savedKept(documents);
                hold(latest.current);
            }),
        [documents],
    );
    return {
        ...held,
        store: (to) => {
            latest.current = { ...latest.current, saved: to(latest.current.saved) };
            hold(latest.current);
            return keepSaved(latest.current.saved);
        },
    };
}

// invariant: the draft, its open source and any unaccepted text are kept on this Mac as they change, never in a folder.
export function DraftWindow({
    documents,
    children,
}: {
    documents: Documents;
    children: ReactNode;
}) {
    const [catalogue] = useState(() => catalogueOf(documents));
    const { saved, store, unread } = useSaved(documents);
    const [active, change] = useState<Active>(() => reopened({ catalogue, documents, saved }));
    const [isKept, tell] = useState(true);
    const isOurs = useRef(active.started);
    // invariant: a window with nothing unsaved lets go of the open draft only when it kept it: another may hold it.
    useEffect(() => {
        if (active.started && dirty(active, saved, documents)) {
            isOurs.current = true;
            tell(keepOpen(active));
            return;
        }
        tell(true);
        if (isOurs.current) {
            isOurs.current = false;
            closeOpen();
        }
    }, [active, documents, saved]);
    return (
        <Given.Provider
            value={{ catalogue, documents, active, change, isKept, saved, store, unread }}
        >
            {children}
        </Given.Provider>
    );
}

export function useTitles(): Readonly<Record<string, string>> {
    return useContext(Given)?.catalogue.jobNames ?? {};
}

export function useBook(): Book {
    const book = useContext(Given);
    if (!book) {
        throw new Error('Editing a draft needs the document reader of the window.');
    }
    return book;
}

export function useDefinitions() {
    const { catalogue } = useBook();
    function lookup(list: List, id: string) {
        const name = id.slice(6);
        return id.startsWith('@spwn/') && Object.hasOwn(catalogue[list], name)
            ? catalogue[list][name]
            : undefined;
    }
    function available(list: List) {
        return Object.entries(catalogue[list]).map(([name, value]) => ({
            id: `@spwn/${name}`,
            value,
        }));
    }
    return { lookup, available };
}
