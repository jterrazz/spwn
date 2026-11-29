import type { ReactElement, ReactNode } from 'react';

// value: the shapes held in place of a body being read: a line of four tiles over five rows.
const TILES = ['first', 'second', 'third', 'fourth'] as const;
const ROWS = ['first', 'second', 'third', 'fourth', 'fifth'] as const;

/** The body of a page being read: its shapes with nothing in them, said to a reader of the screen by `label`. */
export function Loading({ label }: { readonly label: string }): ReactElement {
    return (
        <div aria-busy="true" aria-label={label} className="ui-loading" role="status">
            <div className="ui-tiles">
                {TILES.map((tile) => (
                    <span className="ui-bone ui-bone-tile" key={tile} />
                ))}
            </div>
            <div className="ui-bones">
                {ROWS.map((row) => (
                    <span className="ui-bone ui-bone-row" key={row} />
                ))}
            </div>
        </div>
    );
}

/** A body with nothing to draw: a mark, what is the case, and why or what comes next. */
export function Blank({
    detail,
    mark,
    title,
}: {
    readonly detail: string;
    readonly mark: ReactNode;
    readonly title: string;
}): ReactElement {
    return (
        <div className="ui-blank">
            <span className="ui-blank-mark">{mark}</span>
            <b>{title}</b>
            <span>{detail}</span>
        </div>
    );
}
