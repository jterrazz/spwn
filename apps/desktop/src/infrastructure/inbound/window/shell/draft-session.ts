import { useEffect, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';

import type { Documents } from '../../../../application/gateway/documents.ts';
import { useBegin, usePage } from './context.tsx';
import { route, useValue } from './controls.tsx';
import { useDecision } from './draft-decisions.tsx';
import { opening, original, useBook } from './draft-window.tsx';
import type { Active, Trace } from './draft-window.tsx';
import type { Machinefile, Saved } from './drafts.ts';
import { parseDraft, problem } from './drafts.ts';
import { renderSource } from './source.ts';

type Say = (note: string) => void;

function dirty(
    { buffer, doc, key, name, sourceFile, started, trace }: Active,
    saved: Saved,
    documents: Documents,
) {
    const file = Object.hasOwn(saved, name) ? saved[name] : undefined;
    return (
        buffer !== null ||
        !documents.same(doc, file?.doc ?? sourceFile) ||
        (trace.source !== undefined && trace.source !== (file?.source ?? trace.baseline)) ||
        (started && !file && name !== `${key}-custom`)
    );
}

function useReplacing() {
    const ask = useDecision();
    const { active, saved, documents } = useBook();
    return (replace: () => void) => {
        if (dirty(active, saved, documents)) {
            ask(replace);
        } else {
            replace();
        }
    };
}

export function useEditor() {
    const { open } = usePage();
    const replacing = useReplacing();
    const book = useBook();
    const { active, catalogue, change, documents, saved } = book;
    function editFile(key: string, name: string, doc: Machinefile, from: Trace = {}) {
        replacing(() => {
            change(opening(book, { key, name, doc }, from));
            open(route('compose'));
        });
    }
    function importFile(name: string, source: string) {
        const doc = parseDraft(source, documents);
        const label =
            name
                .replace(/\.ya?ml$/iu, '')
                .toLowerCase()
                .replaceAll(/[^a-z0-9]+/gu, '-')
                .replace(/^-+/u, '')
                .slice(0, 49) || 'import';
        const copy =
            Object.hasOwn(catalogue.machinefiles, label) ||
            ['blank', 'constructor', 'import'].includes(label);
        editFile('import', copy ? `${label}-copy` : label, doc, {
            baseline: source,
            source,
            fileName: name,
        });
    }
    return {
        open,
        editFile,
        importFile,
        saved,
        catalogue,
        original: (key: string) => original(catalogue, key),
        resume:
            active.started &&
            (dirty(active, saved, documents) || !Object.hasOwn(saved, active.name)),
        draftName: active.name,
    };
}

function useClipboard(say: Dispatch<SetStateAction<string>>) {
    const begin = useBegin();
    const [copying, wait] = useState(false);
    function copy(source: string) {
        const pending = 'Copying YAML…';
        wait(true);
        say(pending);
        begin(async () => {
            let result = 'YAML copied.';
            try {
                await navigator.clipboard.writeText(source);
            } catch {
                result = 'Could not copy. Open YAML and copy the text manually.';
            }
            // invariant: an edit or a different draft may have replaced the status during the write.
            say((current) => (current === pending ? result : current));
            wait(false);
        });
    }
    return { copy, copying };
}

function useDraftActions(say: Dispatch<SetStateAction<string>>) {
    const { copy, copying } = useClipboard(say);
    const ask = useDecision();
    const { active, catalogue, documents, change, saved, store } = useBook();
    const { key, name, trace, doc } = active;
    function withText(done: (text: string) => void) {
        try {
            done(renderSource(trace.source, doc, documents));
        } catch (error) {
            say(String(error).slice(0, 210));
        }
    }
    function save() {
        if (
            !/^[a-z0-9][a-z0-9-]{0,55}$/u.test(name) ||
            Object.hasOwn(catalogue.machinefiles, name) ||
            ['blank', 'import', 'constructor'].includes(name)
        ) {
            say('Choose a unique lowercase draft name.');
            return;
        }
        if (Object.hasOwn(saved, name)) {
            ask(replace, name);
        } else {
            replace();
        }
    }
    function replace() {
        withText((source) => {
            const nextTrace = { ...trace, source };
            const next = { ...saved, [name]: { origin: key, doc, ...nextTrace } };
            change({ ...active, trace: nextTrace });
            store(next);
            try {
                sessionStorage.setItem('spwn-machinefiles-v1', JSON.stringify(next));
                say('Saved for this window.');
            } catch {
                say('Saved in memory only. Copy the YAML to a file before leaving.');
            }
        });
    }
    return {
        save,
        copying,
        copy: () => {
            withText(copy);
        },
    };
}

function useSource(say: Say) {
    const { active, change, documents } = useBook();
    const { buffer, doc, trace } = active;
    const [tab, setTab] = useState(buffer === null ? 'Design' : 'YAML');
    const [shown, show] = useState('');
    const source = buffer ?? shown;
    function choose(t: string) {
        if (t === tab) {
            return;
        }
        try {
            if (tab === 'YAML') {
                const x = parseDraft(source, documents);
                change({ ...active, doc: x, trace: { ...trace, source }, buffer: null });
            } else if (t === 'YAML') {
                show(renderSource(trace.source, doc, documents));
            }
        } catch (error) {
            say(String(error).slice(0, 210));
            return;
        }
        setTab(t);
        say('');
    }
    return {
        choose,
        source,
        tab,
        setTab,
        write: (text: string) => {
            change({ ...active, buffer: text });
        },
    };
}

function useBase(key: string) {
    const { fleet } = usePage();
    const library = useValue(fleet.library) ?? [];
    return library.find((l) => [l.id, l.name, l.file].includes(`@spwn/${key}`) || l.id === key);
}

function useSelection(done: () => void) {
    const book = useBook();
    const { active, catalogue, change, saved } = book;
    const replacing = useReplacing();
    return (k: string) => {
        replacing(() => {
            const file = Object.hasOwn(saved, k) ? saved[k] : undefined;
            if (file) {
                change(opening(book, { key: file.origin, name: k, doc: file.doc }, file));
            } else if (k === 'import' && active.trace.baseline !== undefined) {
                const trace = { ...active.trace, source: active.trace.baseline };
                change(opening(book, { key: k, name: active.name, doc: active.sourceFile }, trace));
            } else {
                change(opening(book, { key: k, name: `${k}-custom`, doc: original(catalogue, k) }));
            }
            done();
        });
    };
}

function useChanges(say: Say) {
    const { active, documents, change } = useBook();
    return (doc: Machinefile) => {
        const { trace } = active;
        if (trace.source === undefined || problem(doc) !== '') {
            change({ ...active, doc });
            say('');
            return;
        }
        try {
            const source = renderSource(trace.source, doc, documents);
            change({ ...active, doc, trace: { ...trace, source } });
            say('');
        } catch (error) {
            say(String(error).slice(0, 210));
        }
    };
}

export function useComposer() {
    const { active, change, saved, documents } = useBook();
    const { name, doc, key, sourceFile, trace } = active;
    const [review, showReview] = useState(false);
    const [note, say] = useState('');
    useEffect(() => {
        change((draft) => (draft.started ? draft : { ...draft, started: true }));
    }, [change]);
    const changed = !documents.same(sourceFile, doc);
    const annotated =
        !changed &&
        trace.source !== undefined &&
        trace.baseline !== undefined &&
        trace.source !== trace.baseline;
    const update = useChanges(say);
    const editor = useSource(say);
    const selected = useBase(key);
    const base = key === 'import' ? undefined : selected;
    const switchFile = useSelection(() => {
        editor.setTab('Design');
        say('');
    });
    const actions = useDraftActions(say);
    const model = {
        base,
        changed,
        annotated,
        fileName: trace.fileName,
        doc,
        key,
        name,
        note,
        rename: (value: string) => {
            change({ ...active, name: value });
            say('');
        },
        showReview,
        ...actions,
    };
    const reason = problem(doc);
    const editing = editor.tab === 'YAML';
    const disabled = Boolean(reason) || editing;
    return {
        model,
        sourceFile,
        review,
        switchFile,
        reason,
        editing,
        disabled,
        update,
        editor,
        saved,
    };
}
export type ComposerState = ReturnType<typeof useComposer>;
