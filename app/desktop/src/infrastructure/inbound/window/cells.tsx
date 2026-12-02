import type { Action, Asked, Cell, PageDocument, Pick } from '@spwn/core/extension/display';
import type { ReactElement, ReactNode } from 'react';

import {
    Badge,
    Button,
    Meter,
    Named,
    Segment,
    Spark,
    Tabs,
} from '../../../../../../ui/components/package/src/index.ts';
import { aged, amounted, barred, called, coloured, lasted, parted, shared } from './formed.ts';
import { Icon } from './icons.tsx';

/**
 * What a page hands back: a declared button pressed, which navigates or asks the engine; the names of the calls
 * still `pending`; a `pick` of its span or its scope, by the id of the option; and `again`, the page read anew.
 */
export type Hands = {
    readonly act: (action: Action) => void;
    readonly again: () => void;
    readonly pending: readonly string[];
    readonly pick: (which: keyof Asked, id: string) => void;
};

/** A button a document declares: a press hands it back, and it waits, busy, while its call is made. */
export function Pressed({
    action,
    hands,
    small,
}: {
    readonly action: Action;
    readonly hands: Hands;
    readonly small: boolean;
}): ReactElement {
    return (
        <Button
            busy={hands.pending.includes(called(action))}
            label={action.label}
            press={() => {
                hands.act(action);
            }}
            small={small}
            {...(action.kind === 'call' && action.waits !== undefined
                ? { waits: action.waits }
                : {})}
            weight={action.weight}
        />
    );
}

/** The mark a thing is known by: the dot of its colour when it is nested under another, its icon otherwise. */
export function marked(known: { readonly mark: string; readonly nested: boolean }): ReactElement {
    return known.nested ? (
        <span className="idot" data-colour={known.mark} />
    ) : (
        <span className="nic">
            <Icon name={known.mark} />
        </span>
    );
}

function quiet(text: string): ReactElement {
    return (
        <span className="ui-quiet" title={text}>
            {text}
        </span>
    );
}

type Drawing = { readonly hands: Hands; readonly read: string | undefined };

function measured(cell: Extract<Cell, { readonly kind: 'meter' | 'spark' }>): ReactElement {
    return cell.kind === 'meter' ? (
        <Meter
            colour={coloured(cell.measure)}
            share={shared(cell.amount)}
            text={cell.whole === true ? parted(cell.amount) : amounted(cell.amount)}
        />
    ) : (
        <Spark
            colour={coloured(cell.series.measure)}
            points={barred(cell.series)}
            text={amounted(cell.amount)}
        />
    );
}

/** A cell as it is drawn: by its component, or as the words the window forms from its value. */
export function celled(cell: Cell, { hands, read }: Drawing): ReactElement | string | undefined {
    switch (cell.kind) {
        case 'action': {
            return <Pressed action={cell.action} hands={hands} small />;
        }
        case 'amount': {
            return parted(cell.amount);
        }
        case 'badge': {
            return cell.text === '' ? undefined : <Badge text={cell.text} tone={cell.tone} />;
        }
        case 'duration': {
            return quiet(lasted(cell.seconds));
        }
        case 'instant': {
            return quiet(aged(cell.at, read));
        }
        case 'meter':
        case 'spark': {
            return measured(cell);
        }
        case 'named': {
            return <Named label={cell.label} mark={marked(cell)} />;
        }
        case 'text': {
            return cell.quiet ? quiet(cell.text) : cell.text;
        }
    }
}

function keyed(cells: readonly Cell[], at: number): string {
    const [first] = cells;
    if (first?.kind === 'named') {
        return `${at}:${first.label}`;
    }
    return first?.kind === 'text' ? `${at}:${first.text}` : String(at);
}

/** One row of a table as its component takes it: its cells drawn, its key, and the press that opens its page. */
export type Rowed = {
    readonly cells: readonly ReactNode[];
    readonly key: string;
    readonly press?: () => void;
};

// invariant: a row opens the page its first cell names, when that cell is a named thing that opens one; a row whose
// invariant: first cell opens nothing is not pressed.
export function rowed(cells: readonly Cell[], at: number, drawing: Drawing): Rowed {
    const [first] = cells;
    const to = first?.kind === 'named' ? first.opens : undefined;
    const drawn = { cells: cells.map((cell) => celled(cell, drawing)), key: keyed(cells, at) };
    if (to === undefined) {
        return drawn;
    }
    return {
        ...drawn,
        press: () => {
            drawing.hands.act({ kind: 'open', label: '', page: to, weight: 'plain' });
        },
    };
}

function Picked({
    label,
    pick,
    picked,
}: {
    readonly label: string;
    readonly pick: Pick;
    readonly picked: (id: string) => void;
}): ReactElement {
    return (
        <Segment
            label={label}
            options={pick.options.map((option) => option.label)}
            pick={(_label, at) => {
                const id = pick.options[at]?.id;
                if (id !== undefined) {
                    picked(id);
                }
            }}
            picked={pick.options.findIndex((option) => option.id === pick.picked)}
        />
    );
}

/** What the head of a page holds at its end: the span its document picks, then its buttons, the first leading. */
export function Acts({
    document,
    hands,
}: {
    readonly document: PageDocument;
    readonly hands: Hands;
}): ReactElement | undefined {
    const actions = document.actions ?? [];
    if (actions.length === 0 && document.span === undefined) {
        return undefined;
    }
    return (
        <div className="acts">
            {document.span === undefined ? undefined : (
                <Picked
                    label="Span"
                    pick={document.span}
                    picked={(id) => {
                        hands.pick('span', id);
                    }}
                />
            )}
            {actions.map((action) => (
                <Pressed action={action} hands={hands} key={called(action)} small={false} />
            ))}
        </div>
    );
}

/** The tabs a page is cut in, under its head, when its document has some. */
export function Tabbed({
    document,
    hands,
}: {
    readonly document: PageDocument;
    readonly hands: Hands;
}): ReactElement | undefined {
    const { tabs } = document;
    return tabs === undefined ? undefined : (
        <Tabs
            label="Tabs"
            options={tabs.options.map((option) => option.label)}
            pick={(_label, at) => {
                const id = tabs.options[at]?.id;
                if (id !== undefined) {
                    hands.pick('tabs', id);
                }
            }}
            picked={tabs.options.findIndex((option) => option.id === tabs.picked)}
        />
    );
}

/** The scope of a page, under its head, when its document picks one: everything, or one thing. */
export function Scope({
    document,
    hands,
}: {
    readonly document: PageDocument;
    readonly hands: Hands;
}): ReactElement | undefined {
    return document.scope === undefined ? undefined : (
        <div className="scp">
            <span>Scope</span>
            <Picked
                label="Scope"
                pick={document.scope}
                picked={(id) => {
                    hands.pick('scope', id);
                }}
            />
        </div>
    );
}
