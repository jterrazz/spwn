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
import { Icon } from './icons.tsx';

/** What a page hands back: a declared button pressed, by its intent, and a page a row opens. */
export type Hands = {
    readonly intend: (intent: string) => void;
    readonly open: (page: string) => void;
};

/** A button a document declares: a press hands its intent back, and decides nothing. */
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
            label={action.label}
            press={() => {
                hands.intend(action.intent);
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

function celled(cell: Cell, hands: Hands): ReactElement | string | undefined {
    switch (cell.kind) {
        case 'action': {
            return <Pressed action={cell.action} hands={hands} small />;
        }
        case 'badge': {
            return cell.text === '' ? undefined : <Badge text={cell.text} tone={cell.tone} />;
        }
        case 'meter': {
            return <Meter colour={cell.colour} share={cell.share} text={cell.text} />;
        }
        case 'named': {
            return <Named label={cell.label} mark={marked(cell)} />;
        }
        case 'spark': {
            return <Spark colour={cell.colour} points={cell.series} text={cell.text} />;
        }
        case 'text': {
            return cell.quiet ? (
                <span className="ui-quiet" title={cell.text}>
                    {cell.text}
                </span>
            ) : (
                cell.text
            );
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
export function rowed(cells: readonly Cell[], at: number, hands: Hands): Rowed {
    const [first] = cells;
    const to = first?.kind === 'named' ? first.opens : undefined;
    const drawn = { cells: cells.map((cell) => celled(cell, hands)), key: keyed(cells, at) };
    if (to === undefined) {
        return drawn;
    }
    return {
        ...drawn,
        press: () => {
            hands.open(to);
        },
    };
}

function Picked({
    hands,
    label,
    pick,
}: {
    readonly hands: Hands;
    readonly label: string;
    readonly pick: Pick;
}): ReactElement {
    return (
        <Segment
            label={label}
            options={pick.options}
            pick={(option) => {
                hands.intend(`${pick.intent}:${option}`);
            }}
            picked={pick.picked}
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
                <Picked hands={hands} label="Span" pick={document.span} />
            )}
            {actions.map((action) => (
                <Pressed action={action} hands={hands} key={action.intent} small={false} />
            ))}
        </div>
    );
}

/** The scope of a page, under its head, when its document picks one: every machine, or one. */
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
            <Picked hands={hands} label="Scope" pick={document.scope} />
        </div>
    );
}
