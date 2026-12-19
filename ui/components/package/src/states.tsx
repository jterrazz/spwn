import type { ReactElement, ReactNode } from 'react';

// value: the shapes held in place of a page being read: its head, a line of four tiles, then five rows.
const TILES = ['first', 'second', 'third', 'fourth'] as const;
const ROWS = ['first', 'second', 'third', 'fourth', 'fifth'] as const;

/**
 * A page being read: the shapes of its head and its body with nothing in them, and `label`, said in words over them
 * and to a reader of the screen, so a page being read is never taken for an empty one.
 */
export function Loading({ label }: { readonly label: string }): ReactElement {
    return (
        <div aria-busy="true" aria-label={label} className="ui-loading" role="status">
            <div className="ui-bone-head">
                <span className="ui-bone ui-bone-mark" />
                <div>
                    <span className="ui-bone ui-bone-title" />
                    <span className="ui-bone ui-bone-line" />
                </div>
            </div>
            <div className="ui-tiles" data-count={TILES.length}>
                {TILES.map((tile) => (
                    <span className="ui-bone ui-bone-tile" key={tile} />
                ))}
            </div>
            <div className="ui-bones">
                {ROWS.map((row) => (
                    <span className="ui-bone ui-bone-row" key={row} />
                ))}
            </div>
            <p className="ui-loading-said">{`${label}…`}</p>
        </div>
    );
}

/**
 * A row of something that exists and is not read yet, or is still being made: its mark as a bone, its `label`, and
 * what is `said` of it; `busy` while it is being made, so a reader of the screen hears it is not done.
 */
export function RowBone({
    busy,
    label,
    said,
}: {
    readonly busy: boolean;
    readonly label: string;
    readonly said: string;
}): ReactElement {
    return (
        <span aria-busy={busy} className="ui-row-bone">
            <span className="ui-bone ui-bone-dot" />
            <span className="ui-row-bone-label">{label}</span>
            <span className="ui-row-bone-said">{said}</span>
        </span>
    );
}

/** A body with nothing to draw: a mark, what is the case, why or what comes next, and a button when one answers it. */
export function Blank({
    action,
    detail,
    mark,
    title,
}: {
    readonly action?: ReactNode;
    readonly detail: string;
    readonly mark: ReactNode;
    readonly title: string;
}): ReactElement {
    return (
        <div className="ui-blank">
            <span className="ui-blank-mark">{mark}</span>
            <b>{title}</b>
            <span>{detail}</span>
            {action}
        </div>
    );
}
