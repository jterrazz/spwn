import { Keycap } from '@spwn/components/graphite';
import { useEffect, useRef, useState } from 'react';
import type { ReactElement, RefObject } from 'react';

import { AS_TYPED } from '../parts/typed.ts';
import { I } from '../shell/controls.tsx';
import { CommandOption } from '../ui/dialogs.tsx';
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
    late: 'Still reading your machines and Machinefiles.',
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
                    <CommandOption
                        action={
                            found.doing.kind === 'unavailable'
                                ? { reason: found.doing.reason }
                                : {
                                      onChoose: () => {
                                          run(found, false);
                                      },
                                  }
                        }
                        description={found.said}
                        icon={<I n={iconFor(found)} />}
                        id={`pi${String(place)}`}
                        label={found.label}
                        selected={place === on}
                        trailing={<I n="corner-down-left" />}
                    />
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

const destinations: Record<string, string> = {
    overview: 'house',
    machines: 'stack',
    build: 'draft',
    'library/gallery': 'shelf',
    'library/images': 'hard-drive',
    journal: 'journal',
    'overview/health': 'pulse',
    'overview/rules': 'list-checks',
    devices: 'device',
    extensions: 'blocks',
    settings: 'preferences',
};

function iconFor(found: Found): string {
    if (found.group === 'Machines') {
        return found.machine === undefined ? 'device' : 'guest';
    }
    if (found.doing.kind === 'go') {
        return destinations[found.doing.route] ?? 'arrow-up-right';
    }
    if (found.doing.kind === 'spawn' || found.doing.kind === 'pair') {
        return 'plus';
    }
    return 'terminal';
}

function hints(selected?: Found) {
    if (selected?.doing.kind === 'unavailable') {
        return <span role="status">{selected.doing.reason}</span>;
    }
    if (!selected) {
        return <span>Try a machine name, page or action.</span>;
    }
    return (
        <>
            <span>
                <Keycap>↑</Keycap>
                <Keycap>↓</Keycap> Navigate
            </span>
            {selected.machine !== undefined && (
                <span>
                    <Keycap>⌘</Keycap>
                    <Keycap>↵</Keycap> Machine action
                </span>
            )}
            <span>
                <Keycap>↵</Keycap> {selected.doing.kind === 'go' ? 'Open' : 'Select'}
            </span>
        </>
    );
}

function Search({
    active,
    close,
    field,
    query,
    write,
}: {
    readonly active: string | undefined;
    readonly close: () => void;
    readonly field: RefObject<HTMLInputElement | null>;
    readonly query: string;
    readonly write: (text: string) => void;
}): ReactElement {
    return (
        <div className="command-search">
            <I n="search" />
            <input
                aria-activedescendant={active}
                aria-controls="pl"
                aria-expanded="true"
                aria-label="Find or do"
                {...AS_TYPED}
                data-in="pal"
                onChange={(event) => {
                    write(event.target.value);
                }}
                placeholder="Find a machine, a page or an action…"
                ref={field}
                role="combobox"
                value={query}
            />
            <button aria-label="Close" onClick={close} type="button">
                <Keycap>esc</Keycap>
            </button>
        </div>
    );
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
    }, [on, query]);
    return (
        <Over
            close={close}
            keyed={(event) => {
                moved(event, { on, rows, run, setAt });
            }}
            top
        >
            <div
                aria-label="Command palette"
                aria-modal="true"
                className="palb enter"
                role="dialog"
                tabIndex={-1}
            >
                <Search
                    active={rows.length > 0 ? `pi${String(on)}` : undefined}
                    close={close}
                    field={field}
                    query={query}
                    write={(text) => {
                        setQuery(text);
                        setAt(0);
                    }}
                />
                <div className="pl" id="pl" role="listbox">
                    <Rows lacks={lacks} on={on} rows={rows} run={run} />
                </div>
                <div className="pf2">{hints(rows[on])}</div>
            </div>
        </Over>
    );
}
