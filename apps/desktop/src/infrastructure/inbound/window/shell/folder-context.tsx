import { createContext, useContext, useState } from 'react';
import type { ReactNode } from 'react';

import { useBook } from './draft-window.tsx';
import type { List } from './drafts.ts';
import type { Folder } from './folders.ts';

type Snapshot = {
    folder: Folder | undefined;
    replace: (folder: Folder | undefined) => void;
};

const Local = createContext<Snapshot | undefined>(undefined);

export function FolderProvider({ children }: { children: ReactNode }) {
    const [folder, replace] = useState<Folder>();
    return <Local.Provider value={{ folder, replace }}>{children}</Local.Provider>;
}

export function useFolder() {
    const context = useContext(Local);
    if (!context) {
        throw new Error('The local folder belongs to the window.');
    }
    return context;
}

export function useDefinitions() {
    const { catalogue } = useBook();
    const { folder } = useFolder();
    function lookup(list: List, id: string) {
        if (id.startsWith('@spwn/')) {
            const name = id.slice(6);
            return Object.hasOwn(catalogue[list], name) ? catalogue[list][name] : undefined;
        }
        if (!folder) {
            return;
        }
        const prefix = `@${folder.alias}/`;
        return folder[list].get(id.startsWith(prefix) ? id.slice(prefix.length) : id);
    }
    function available(list: List) {
        const supplied = Object.entries(catalogue[list]).map(([name, value]) => ({
            id: `@spwn/${name}`,
            value,
        }));
        const local =
            folder && folder.alias !== 'spwn'
                ? [...folder[list]].map(([name, value]) => ({
                      id: `@${folder.alias}/${name}`,
                      value,
                  }))
                : [];
        return [...local, ...supplied];
    }
    return { folder, lookup, available };
}
