import type { ReactElement, ReactNode } from 'react';

import type { Tone } from './blocks.tsx';

/**
 * What a card shows of its thing, in a well: a few words above, and under them its series as bars, the place of a
 * screen as two neutral windows, or nothing.
 */
export function Well({
    colour,
    points,
    says,
    screen,
}: {
    readonly colour?: string;
    readonly points?: readonly number[];
    readonly says: string;
    readonly screen: boolean;
}): ReactElement {
    return (
        <div className="ui-well">
            {screen ? (
                <div aria-hidden="true" className="ui-screen">
                    <i />
                    <i />
                </div>
            ) : undefined}
            <em>{says}</em>
            {points === undefined ? undefined : (
                <span aria-hidden="true" className="ui-series" data-colour={colour}>
                    {points.map((point, at) => (
                        <i
                            key={`${at}:${point}`}
                            style={{ height: `${Math.min(100, Math.max(0, point))}%` }}
                        />
                    ))}
                </span>
            )}
        </div>
    );
}

type Card = {
    readonly badge?: ReactNode;
    readonly bare: boolean;
    readonly figures?: readonly { readonly text: string; readonly title: string }[];
    readonly key: string;
    readonly label: string;
    readonly line: string;
    readonly mark: ReactNode;
    readonly press?: () => void;
    readonly preview?: ReactNode;
    readonly toggle?: { readonly on: boolean; readonly switch: ReactNode };
    readonly trailing?: string;
    readonly way?: ReactNode;
};

function One({ card }: { readonly card: Card }): ReactElement {
    const named = [
        'ui-card',
        card.press === undefined ? '' : 'ui-go',
        card.trailing === undefined ? '' : 'ui-rowed',
    ];
    return (
        <div
            className={named.filter((name) => name !== '').join(' ')}
            onClick={card.press}
            onKeyDown={(event) => {
                if (event.key === 'Enter' && event.target === event.currentTarget) {
                    card.press?.();
                }
            }}
            role={card.press === undefined ? undefined : 'button'}
            tabIndex={card.press === undefined ? undefined : 0}
        >
            <div className="ui-card-head">
                {card.bare ? card.mark : <span className="ui-mark">{card.mark}</span>}
                <div data-off={card.toggle?.on === false ? true : undefined}>
                    <b>{card.label}</b>
                    <span className="ui-quiet">{card.line}</span>
                </div>
                {card.badge}
                {card.toggle?.switch}
                {card.trailing === undefined ? undefined : (
                    <span className="ui-dim">{card.trailing}</span>
                )}
                {card.way === undefined ? undefined : <span className="ui-way">{card.way}</span>}
            </div>
            {card.preview}
            {card.figures === undefined ? undefined : (
                <div className="ui-figures">
                    {card.figures.map((figure) => (
                        <span key={figure.title}>
                            <span className="ui-quiet">{figure.title}</span>
                            <b>{figure.text}</b>
                        </span>
                    ))}
                </div>
            )}
        </div>
    );
}

/**
 * Cards, so many `across` a line. Each is a thing by its name: its mark, on a tile unless it is `bare`, its name
 * over one line, the badge of its state, the switch at its end, its name quiet while that switch is off, the `way`
 * it leads when it says one, what it shows in a well or as a glimpse, a few figures each under its title, and, on a
 * card that is one row, what is said at its end. A card with
 * somewhere to go is pressed, by the pointer or by Enter.
 */
export function Cards({
    across,
    cards,
}: {
    readonly across: 1 | 2 | 3;
    readonly cards: readonly Card[];
}): ReactElement {
    return (
        <div className="ui-cards" data-across={across}>
            {cards.map((card) => (
                <One card={card} key={card.key} />
            ))}
        </div>
    );
}

/**
 * Settings in a card, one to a line: what each is over what it does, then what it is changed with, at the end of the
 * line.
 */
export function Form({
    rows,
}: {
    readonly rows: readonly {
        readonly control: ReactNode;
        readonly detail: string;
        readonly label: string;
    }[];
}): ReactElement {
    return (
        <div className="ui-card ui-flush">
            {rows.map((row) => (
                <div className="ui-setting" key={row.label}>
                    <div>
                        <b>{row.label}</b>
                        <small>{row.detail}</small>
                    </div>
                    {row.control}
                </div>
            ))}
        </div>
    );
}

/** A glimpse of a palette: one swatch per colour, each named by its token. */
export function Swatches({ colours }: { readonly colours: readonly string[] }): ReactElement {
    return (
        <div aria-hidden="true" className="ui-sample ui-swatches">
            {colours.map((colour, at) => (
                <i key={`${at}:${colour}`} style={{ background: `var(--${colour})` }} />
            ))}
        </div>
    );
}

/** A glimpse of a set of marks: each one drawn, six to a line. */
export function Glyphs({
    marks,
}: {
    readonly marks: readonly { readonly key: string; readonly mark: ReactNode }[];
}): ReactElement {
    return (
        <div aria-hidden="true" className="ui-sample ui-glyphs">
            {marks.map((glyph) => (
                <span key={glyph.key}>{glyph.mark}</span>
            ))}
        </div>
    );
}

/** A glimpse of a page: the sketch of a bar beside three lines. */
export function Sketch(): ReactElement {
    return (
        <div aria-hidden="true" className="ui-sample ui-sketch">
            <i />
            <span>
                <i />
                <i />
                <i />
            </span>
        </div>
    );
}

/** A list in a card, one item to a line: a dot in its tone, its words, then what is read of it at the end. */
export function List({
    items,
}: {
    readonly items: readonly {
        readonly key: string;
        readonly label: string;
        readonly tone: Tone;
        readonly value?: ReactNode;
    }[];
}): ReactElement {
    return (
        <div className="ui-card ui-flush">
            {items.map((item) => (
                <div className="ui-item" key={item.key}>
                    <span className="ui-item-says">
                        <span className="ui-pip" data-tone={item.tone} />
                        <span>{item.label}</span>
                    </span>
                    {item.value}
                </div>
            ))}
        </div>
    );
}

/** Facts in a card, one to a line: what it is, then what was read of it, at the end of the line. */
export function Facts({
    facts,
}: {
    readonly facts: readonly { readonly label: string; readonly value: ReactNode }[];
}): ReactElement {
    return (
        <div className="ui-card">
            <dl className="ui-facts">
                {facts.flatMap((fact) => [
                    <dt key={`${fact.label}:label`}>{fact.label}</dt>,
                    <dd key={`${fact.label}:value`}>{fact.value}</dd>,
                ])}
            </dl>
        </div>
    );
}
