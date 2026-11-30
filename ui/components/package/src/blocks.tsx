import type { ReactElement, ReactNode } from 'react';

/** What a mark or a notice means, as a colour: none for `plain`. */
export type Tone = 'bad' | 'busy' | 'new' | 'ok' | 'plain' | 'warn';

/**
 * A button: its label, how much it weighs, small in a row or a notice, `filled` when it is the one that answers a
 * sheet, and what a press does. While `busy`, what it asked is being done: it says so and takes no press; `off`, it
 * takes none until what it waits for is given; and when it `waits` for something not built, it takes none and says
 * what it waits for.
 */
export function Button({
    busy,
    filled,
    label,
    off,
    press,
    small,
    waits,
    weight,
}: {
    readonly busy?: boolean;
    readonly filled?: boolean;
    readonly label: string;
    readonly off?: boolean;
    readonly press: () => void;
    readonly small: boolean;
    readonly waits?: string;
    readonly weight: 'danger' | 'plain' | 'primary';
}): ReactElement {
    return (
        <button
            aria-busy={busy === true ? true : undefined}
            className={small ? 'ui-btn ui-sm' : 'ui-btn'}
            data-filled={filled === true ? true : undefined}
            data-weight={weight}
            disabled={busy === true || off === true || waits !== undefined}
            onClick={(event) => {
                event.stopPropagation();
                press();
            }}
            title={waits}
            type="button"
        >
            {label}
        </button>
    );
}

/** One choice among a few, as a segment: the option picked is pressed, and a press on another picks it. */
export function Segment({
    label,
    options,
    pick,
    picked,
}: {
    readonly label: string;
    readonly options: readonly string[];
    readonly pick: (option: string, at: number) => void;
    readonly picked: number;
}): ReactElement {
    return (
        <span aria-label={label} className="ui-seg" role="group">
            {options.map((option, at) => (
                <button
                    aria-pressed={at === picked}
                    key={option}
                    onClick={() => {
                        pick(option, at);
                    }}
                    type="button"
                >
                    {option}
                </button>
            ))}
        </span>
    );
}

/**
 * A switch, on or off, read by its label: a press hands back the wish to turn it the other way. While `busy`, what it
 * asked is being done, and it takes no press; when it `waits` for something not built, it takes none and says what
 * it waits for.
 */
export function Switch({
    busy,
    label,
    on,
    press,
    waits,
}: {
    readonly busy: boolean;
    readonly label: string;
    readonly on: boolean;
    readonly press: () => void;
    readonly waits?: string;
}): ReactElement {
    return (
        <button
            aria-busy={busy ? true : undefined}
            aria-checked={on}
            aria-label={label}
            className="ui-switch"
            disabled={busy || waits !== undefined}
            onClick={(event) => {
                event.stopPropagation();
                press();
            }}
            role="switch"
            title={waits}
            type="button"
        />
    );
}

/** One thing said above the rest of a page, under its tone, with the button that answers it when it has one. */
export function Notice({
    action,
    detail,
    title,
    tone,
}: {
    readonly action?: ReactNode;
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
            {action}
        </div>
    );
}

/** A few words under a tone, as a pill: one line, cut short where its place ends, whole in its title. */
export function Badge({
    text,
    tone,
}: {
    readonly text: string;
    readonly tone: Tone;
}): ReactElement {
    return (
        <span className="ui-badge" data-tone={tone} title={text}>
            <span>{text}</span>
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

function Series({
    colour,
    points,
    small,
}: {
    readonly colour: string | undefined;
    readonly points: readonly number[];
    readonly small: boolean;
}): ReactElement {
    return (
        <span
            aria-hidden="true"
            className={small ? 'ui-series ui-sm' : 'ui-series'}
            data-colour={colour}
        >
            {points.map((point, at) => (
                <i
                    key={`${at}:${point}`}
                    style={{ height: `${Math.min(100, Math.max(0, point))}%` }}
                />
            ))}
        </span>
    );
}

/** A short series beside its last figure, at the end of its cell. */
export function Spark({
    colour,
    points,
    text,
}: {
    readonly colour: string;
    readonly points: readonly number[];
    readonly text: string;
}): ReactElement {
    return (
        <span className="ui-measure">
            <Series colour={colour} points={points} small />
            <span>{text}</span>
        </span>
    );
}

/** A share of a whole, out of a hundred, as a bar beside its figure, at the end of its cell. */
export function Meter({
    colour,
    share,
    text,
}: {
    readonly colour: string;
    readonly share: number;
    readonly text: string;
}): ReactElement {
    return (
        <span className="ui-measure">
            <span aria-hidden="true" className="ui-meter" data-colour={colour}>
                <i style={{ width: `${Math.min(100, Math.max(0, share))}%` }} />
            </span>
            <span>{text}</span>
        </span>
    );
}

/**
 * A row of summaries, as many to a line as it holds. Each is its title, one figure with its unit, or the unit alone
 * as the words that matter when there is no figure, then one line, and its series as bars when it has one. A tile
 * with no series draws none: never a flat line in its place.
 */
export function Tiles({
    tiles,
}: {
    readonly tiles: readonly {
        readonly colour?: string;
        readonly figure: string | undefined;
        readonly line: string;
        readonly series: readonly number[] | undefined;
        readonly title: string;
        readonly unit: string;
    }[];
}): ReactElement {
    return (
        <div className="ui-tiles" data-count={tiles.length}>
            {tiles.map((tile) => (
                <div className="ui-card" key={tile.title}>
                    <div className={tile.line === '' ? undefined : 'ui-told'}>
                        <div className="ui-quiet">{tile.title}</div>
                        {tile.figure === undefined ? (
                            <div className="ui-value">{tile.unit}</div>
                        ) : (
                            <div className="ui-figure">
                                {tile.figure}
                                {tile.unit === '' ? undefined : ' '}
                                {tile.unit === '' ? undefined : <small>{tile.unit}</small>}
                            </div>
                        )}
                        {tile.line === '' ? undefined : <div className="ui-quiet">{tile.line}</div>}
                    </div>
                    {tile.series === undefined || tile.series.length === 0 ? undefined : (
                        <Series colour={tile.colour} points={tile.series} small={false} />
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
