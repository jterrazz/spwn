import { useDeletion } from './draft-decisions.tsx';
import { unstarted, useBook } from './draft-window.tsx';
import type { Saved } from './drafts.ts';
import { dirty } from './kept.ts';

const without = (saved: Saved, name: string): Saved =>
    Object.fromEntries(Object.entries(saved).filter(([one]) => one !== name));

// invariant: a saved draft that changed since its file was asked for is not what was written, and stays.
/** What takes a draft out of the drafts once its file is written, under the name it was saved by. */
export function useForgetting() {
    const { active, catalogue, change, documents, saved, store } = useBook();
    return () => {
        const { kept = '' } = active;
        const text = saved[kept]?.source;
        store((now) => (now[kept]?.source === text ? without(now, kept) : now));
        change((now) => (now === active ? unstarted({ catalogue, documents, saved }) : now));
    };
}

/** What throws a draft away once its person said so: a saved one by its name, or the one left open. */
export function useDiscarding() {
    const ask = useDeletion();
    const { active, catalogue, change, documents, saved, store } = useBook();
    const fresh = () => {
        change(unstarted({ catalogue, documents, saved }));
    };
    return {
        open: () => {
            ask(active.name || 'Untitled', fresh);
        },
        saved: (name: string) => {
            ask(name, () => {
                store((now) => without(now, name));
                // invariant: what was typed since it was saved is another draft, which stays open.
                if (active.kept === name && !dirty(active, saved, documents)) {
                    fresh();
                } else if (active.kept === name) {
                    change({ ...active, kept: undefined });
                }
            });
        },
    };
}
