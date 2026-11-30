import type { ReactElement, ReactNode } from 'react';

type Line = {
    readonly change: 'added' | 'changed' | 'plain';
    readonly key: string | undefined;
    readonly lead: string;
    readonly rest: string;
};

function written(line: Line, at: number): ReactNode {
    if (line.change !== 'plain') {
        return (
            <span data-change={line.change} key={at}>
                {line.lead}
                {line.key}
                {line.rest}
            </span>
        );
    }
    return (
        <span key={at}>
            {line.lead}
            {line.key === undefined ? undefined : <span className="ui-key">{line.key}</span>}
            {line.rest}
        </span>
    );
}

/**
 * The lines of a file, as they are written, in one well that scrolls sideways and never wraps. A line is its
 * `lead`, the `key` it sets when it sets one, and the `rest`; one that was added or changed is drawn whole in the
 * colour of its change.
 */
export function Code({ lines }: { readonly lines: readonly Line[] }): ReactElement {
    return (
        <pre className="ui-code">
            {lines.flatMap((line, at) =>
                at === 0 ? [written(line, at)] : ['\n', written(line, at)],
            )}
        </pre>
    );
}

/**
 * Another thing by its name, as a chip: behind its mark when it is said for itself, plain when it is `quiet`, and
 * pressed when it has somewhere to go.
 */
export function Chip({
    label,
    mark,
    press,
    quiet,
}: {
    readonly label: string;
    readonly mark?: ReactNode;
    readonly press?: () => void;
    readonly quiet: boolean;
}): ReactElement {
    return (
        <button
            className={quiet ? 'ui-chip ui-plain' : 'ui-chip'}
            disabled={press === undefined}
            onClick={press}
            type="button"
        >
            {mark}
            {label}
        </button>
    );
}

/** What a thing is made of, in a card: one line per label, each a few chips and the words between them. */
export function Holds({
    rows,
}: {
    readonly rows: readonly {
        readonly key: string;
        readonly label: string;
        readonly parts: readonly ReactNode[];
    }[];
}): ReactElement {
    return (
        <div className="ui-card ui-holds">
            {rows.map((row) => (
                <div className="ui-held" key={row.key}>
                    <span className="ui-quiet">{row.label}</span>
                    <div>{row.parts}</div>
                </div>
            ))}
        </div>
    );
}

type Twig = {
    readonly current: boolean;
    readonly deep: 0 | 1 | 2;
    readonly key: string;
    readonly label: string;
    readonly mark?: ReactNode;
    readonly note?: { readonly text: string; readonly urgent: boolean };
    readonly press: () => void;
    readonly small?: string;
};

function Row({ row }: { readonly row: Twig }): ReactElement {
    return (
        <button
            aria-current={row.current ? 'page' : undefined}
            className="ui-twig"
            data-deep={row.deep}
            onClick={row.press}
            type="button"
        >
            {row.mark === undefined ? undefined : <span className="ui-twig-mark">{row.mark}</span>}
            <span className="ui-twig-label">
                {row.small === undefined ? (
                    row.label
                ) : (
                    <>
                        <b>{row.label}</b> <small>{row.small}</small>
                    </>
                )}
            </span>
            {row.note === undefined ? undefined : (
                <span className={row.note.urgent ? 'ui-twig-note ui-urgent' : 'ui-twig-note'}>
                    {row.note.text}
                </span>
            )}
        </button>
    );
}

/**
 * A tree of files beside the one open in it: the `field` that filters it, its rows, a source, a folder or a file
 * each at its depth, the current one marked, and the sentence `none` when no row is left; then, beside the tree,
 * what is open.
 */
export function Files({
    children,
    field,
    none,
    rows,
}: {
    readonly children: ReactNode;
    readonly field: ReactNode;
    readonly none: string;
    readonly rows: readonly Twig[];
}): ReactElement {
    return (
        <div className="ui-files">
            <div className="ui-tree">
                {field}
                {rows.length === 0 ? (
                    <p className="ui-none-left">{none}</p>
                ) : (
                    rows.map((row) => <Row key={row.key} row={row} />)
                )}
            </div>
            <div className="ui-beside">{children}</div>
        </div>
    );
}
