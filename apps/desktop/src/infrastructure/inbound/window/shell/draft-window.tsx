import { createContext, useContext, useState } from 'react';
import type { Dispatch, ReactNode, SetStateAction } from 'react';

import type { Documents } from '../../../../application/gateway/documents.ts';
import { parseDraft, restoreDrafts } from './drafts.ts';
import type { List, Machinefile, Saved } from './drafts.ts';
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
    started: boolean;
};

type Book = {
    documents: Documents;
    catalogue: Catalogue;
    active: Active;
    change: Dispatch<SetStateAction<Active>>;
    saved: Saved;
    store: Dispatch<SetStateAction<Saved>>;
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
    book: Pick<Book, 'catalogue' | 'documents'>,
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
    return { key, name, doc: structuredClone(doc), trace, sourceFile, buffer: null, started: true };
}

function restore(documents: Documents) {
    try {
        return restoreDrafts(sessionStorage.getItem('spwn-machinefiles-v1') ?? '{}', documents);
    } catch {
        return {};
    }
}

// invariant: the draft, its open source and any unaccepted text belong to this window alone.
export function DraftWindow({
    documents,
    children,
}: {
    documents: Documents;
    children: ReactNode;
}) {
    const [catalogue] = useState(() => catalogueOf(documents));
    const [saved, store] = useState<Saved>(() => restore(documents));
    const [active, change] = useState<Active>(() => ({
        ...opening(
            { documents, catalogue },
            { key: 'developer', name: 'developer-custom', doc: original(catalogue, 'developer') },
        ),
        started: false,
    }));
    return (
        <Given.Provider value={{ catalogue, documents, active, change, saved, store }}>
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
