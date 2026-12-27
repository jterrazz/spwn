import { useEffect, useRef, useState } from 'react';
import type { ReactElement } from 'react';

import { AS_TYPED } from '../parts/typed.ts';
import type { Found } from './found.ts';
import { Over } from './over.tsx';
import type { Key } from './over.tsx';
import type { Around } from './read.ts';

function rowKey({ group, label, doing }: Found): string {
    const id =
        doing.kind === 'go'
            ? doing.route
            : doing.kind === 'act'
              ? doing.call.windowDevice
              : undefined;
    return `${group}:${label}:${id ?? ''}`;
}

// invariant: nothing is said to match nothing while what it is looked for in is not all read.
const NONE = {
    late: 'Still reading your machines and Library.',
    unread: 'Nothing matches in what Spwn could read.',
} as const;

function Rows({
    lacks,
    on,
    rows,
    run,
}: {
    readonly lacks: Around['lacks'];
    readonly on: number;
    readonly rows: readonly Found[];
    readonly run: (found: Found, verb: boolean) => void;
}): ReactElement {
    if (rows.length === 0) {
        return (
            <div className="empty">{lacks === undefined ? 'Nothing matches.' : NONE[lacks]}</div>
        );
    }
    return (
        <>
            {rows.map((found, place) => (
                <div key={rowKey(found)} style={{ display: 'contents' }}>
                    {rows[place - 1]?.group === found.group ? null : (
                        <div className="pg2" role="presentation">
                            {found.group}
                        </div>
                    )}
                    <button
                        aria-selected={place === on}
                        className="pi"
                        disabled={found.doing.kind === 'unavailable'}
                        id={`pi${String(place)}`}
                        onClick={() => {
                            run(found, false);
                        }}
                        role="option"
                        tabIndex={-1}
                        title={found.doing.kind === 'unavailable' ? found.doing.reason : undefined}
                        type="button"
                    >
                        <span className="l">{found.label}</span>
                        {found.said === undefined ? null : <span className="k">{found.said}</span>}
                    </button>
                </div>
            ))}
        </>
    );
}

type Moving = {
    readonly on: number;
    readonly rows: readonly Found[];
    readonly run: (found: Found, verb: boolean) => void;
    readonly setAt: (at: number) => void;
};

function moved(event: Key, { on, rows, run, setAt }: Moving): void {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const count = Math.max(1, rows.length);
        setAt((on + (event.key === 'ArrowDown' ? 1 : -1) + count) % count);
    } else if (event.key === 'Enter') {
        event.preventDefault();
        const found = rows[on];
        if (found !== undefined && found.doing.kind !== 'unavailable') {
            run(found, event.metaKey || event.ctrlKey);
        }
    }
}

const KEYS: readonly (readonly [key: string, said: string])[] = [
    ['↑↓', 'to move'],
    ['↵', 'to open'],
    ['⌘↵', 'its verb'],
    ['esc', 'to close'],
];

function hints(selected: Found['doing'] | undefined) {
    if (selected?.kind === 'unavailable') {
        return <span role="status">{selected.reason}</span>;
    }
    return KEYS.map(([key, said]) => (
        <span key={key}>
            <kbd>{key}</kbd> {said}
        </span>
    ));
}

// invariant: the palette keeps the focus in its field: arrows move the row, Enter opens it, ⌘Enter runs the verb of a
// invariant: machine's row (which still confirms), Escape closes; a press outside closes it.
export function Palette({
    close,
    find,
    lacks,
    run,
}: {
    readonly close: () => void;
    readonly find: (query: string) => readonly Found[];
    readonly lacks: Around['lacks'];
    readonly run: (found: Found, verb: boolean) => void;
}): ReactElement {
    const [query, setQuery] = useState('');
    const [at, setAt] = useState(0);
    const field = useRef<HTMLInputElement>(null);
    const rows = find(query);
    const on = Math.min(at, Math.max(0, rows.length - 1));
    useEffect(() => {
        field.current?.focus();
    }, []);
    useEffect(() => {
        document.querySelector(`#pi${String(on)}`)?.scrollIntoView({ block: 'nearest' });
    }, [on]);
    return (
        <Over
            close={close}
            keyed={(event) => {
                moved(event, { on, rows, run, setAt });
            }}
            top
        >
            <div
                aria-label="Find or do"
                aria-modal="true"
                className="palb enter"
                role="dialog"
                tabIndex={-1}
            >
                <input
                    aria-activedescendant={rows.length > 0 ? `pi${String(on)}` : undefined}
                    aria-controls="pl"
                    aria-expanded="true"
                    {...AS_TYPED}
                    data-in="pal"
                    onChange={(event) => {
                        setQuery(event.target.value);
                        setAt(0);
                    }}
                    placeholder="Find a machine, a page or an action…"
                    ref={field}
                    role="combobox"
                    value={query}
                />
                <div className="pl" id="pl" role="listbox">
                    <Rows lacks={lacks} on={on} rows={rows} run={run} />
                </div>
                <div className="pf2">{hints(rows[on]?.doing)}</div>
            </div>
        </Over>
    );
}
