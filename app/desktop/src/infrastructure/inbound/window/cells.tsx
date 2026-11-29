import type { ReactElement, ReactNode } from 'react';

import {
    Badge,
    Button,
    Meter,
    Named,
    Segment,
    Spark,
} from '../../../../../../ui/components/package/src/index.ts';
import type { Action, Cell, PageDocument, Pick } from '../../../application/page/document.ts';
import { aged, amounted, barred, called, coloured, lasted, shared } from './formed.ts';
import { Icon } from './icons.tsx';

/**
 * What a page hands back: a declared button pressed, which navigates or asks the engine; the names of the calls
 * still `pending`; a `pick` of its span or its scope, by the id of the option; and `again`, the page read anew.
 */
export type Hands = {
    readonly act: (action: Action) => void;
    readonly again: () => void;
    readonly pending: readonly string[];
    readonly pick: (which: 'scope' | 'span', id: string) => void;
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
            weight={action.weight}
        />
    );
}

function marked(cell: Extract<Cell, { readonly kind: 'named' }>): ReactElement {
    return cell.nested ? (
        <span className="idot" data-colour={cell.mark} />
    ) : (
        <span className="nic">
            <Icon name={cell.mark} />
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
            text={amounted(cell.amount)}
        />
    ) : (
        <Spark
            colour={coloured(cell.series.measure)}
            points={barred(cell.series)}
            text={amounted(cell.amount)}
        />
    );
}

function celled(cell: Cell, { hands, read }: Drawing): ReactElement | string | undefined {
    switch (cell.kind) {
        case 'action': {
            return <Pressed action={cell.action} hands={hands} small />;
        }
        case 'amount': {
            return amounted(cell.amount);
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
