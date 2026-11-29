import type { ReactElement, ReactNode } from 'react';

/** What a mark or a notice means, as a colour: none for `plain`. */
export type Tone = 'bad' | 'new' | 'ok' | 'plain' | 'warn';

/** One thing said above the rest of a page, under its tone. */
export function Notice({
    detail,
    title,
    tone,
}: {
    readonly detail: string;
    readonly title: string;
    readonly tone: Tone;
}): ReactElement {
    return (
        <div className="ui-notice" data-tone={tone}>
            <span className="ui-pip" />
            <div>
                <b>{title}</b>
                <span>{detail}</span>
            </div>
        </div>
    );
}

/** A few words under a tone, as a pill. */
export function Badge({
    text,
    tone,
}: {
    readonly text: string;
    readonly tone: Tone;
}): ReactElement {
    return (
        <span className="ui-badge" data-tone={tone}>
            {text}
        </span>
    );
}

/** A thing by its name, behind the mark it is known by. */
export function Named({
    label,
    mark,
}: {
    readonly label: string;
    readonly mark: ReactNode;
}): ReactElement {
    return (
        <span className="ui-named">
            {mark}
            {label}
        </span>
    );
}

function Series({ points }: { readonly points: readonly number[] }): ReactElement {
    const most = Math.max(...points, 1);
    return (
        <span aria-hidden="true" className="ui-series">
            {points.map((point, at) => (
                <i
                    key={`${at}:${point}`}
                    style={{ height: `${Math.round((Math.max(point, 0) / most) * 100)}%` }}
                />
            ))}
        </span>
    );
}

/**
 * A row of summaries, four to a line. Each is its title, one figure with its unit, or the unit alone as the words
 * that matter when there is no figure, then one line, and its series as bars when it has one. A tile with no series
 * draws none: never a flat line in its place.
 */
export function Tiles({
    tiles,
}: {
    readonly tiles: readonly {
        readonly figure: string | undefined;
        readonly line: string;
        readonly series: readonly number[] | undefined;
        readonly title: string;
        readonly unit: string;
    }[];
}): ReactElement {
    return (
        <div className="ui-tiles">
            {tiles.map((tile) => (
                <div className="ui-card" key={tile.title}>
                    <span className="ui-quiet">{tile.title}</span>
                    {tile.figure === undefined ? (
                        <span className="ui-value">{tile.unit}</span>
                    ) : (
                        <span className="ui-figure">
                            {tile.figure}
                            {tile.unit === '' ? undefined : <small>{tile.unit}</small>}
                        </span>
                    )}
                    {tile.line === '' ? undefined : <span className="ui-quiet">{tile.line}</span>}
                    {tile.series === undefined || tile.series.length === 0 ? undefined : (
                        <Series points={tile.series} />
                    )}
                </div>
            ))}
        </div>
    );
}

/** One compact line of briefs, each a title and its few words; the sentence `none` in their place when it has none. */
export function Briefs({
    briefs,
    none,
}: {
    readonly briefs: readonly { readonly says: string; readonly title: string }[];
    readonly none: string;
}): ReactElement {
    return (
        <div className="ui-card ui-briefs">
            {briefs.length === 0 ? (
                <span className="ui-quiet">{none}</span>
            ) : (
                briefs.map((brief) => (
                    <span className="ui-brief" key={brief.title}>
                        <span className="ui-quiet">{brief.title}</span>
                        {brief.says}
                    </span>
                ))
            )}
        </div>
    );
}

/**
 * A table under its title: one head per column, one row per key, and the sentence `none` in place of the rows when
 * there is none, so an empty table is never a blank card.
 */
export function Table({
    columns,
    none,
    rows,
    title,
}: {
    readonly columns: readonly string[];
    readonly none: string;
    readonly rows: readonly { readonly cells: readonly ReactNode[]; readonly key: string }[];
    readonly title: string;
}): ReactElement {
    return (
        <section className="ui-section">
            <h4>{title}</h4>
            <div className="ui-card ui-flush">
                {rows.length === 0 ? (
                    <p className="ui-none">{none}</p>
                ) : (
                    <table className="ui-table">
                        <thead>
                            <tr>
                                {columns.map((column, at) => (
                                    <th key={`${at}:${column}`} scope="col">
                                        {column}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((row) => (
                                <tr key={row.key}>
                                    {row.cells.map((cell, at) => (
                                        <td key={`${at}:${columns[at] ?? ''}`}>{cell}</td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>
        </section>
    );
}
