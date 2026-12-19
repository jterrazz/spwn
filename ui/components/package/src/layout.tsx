import { useEffect, useRef } from 'react';
import type { ReactElement, ReactNode } from 'react';

/**
 * A part of a body under its title, with what is said at the end of the title when something is. A part with no
 * title draws none: its content stands alone.
 */
export function Section({
    aside,
    children,
    title,
}: {
    readonly aside?: ReactNode;
    readonly children: ReactNode;
    readonly title: string;
}): ReactElement {
    return (
        <section className="ui-section">
            {title === '' ? undefined : (
                <div className="ui-title">
                    <h4>{title}</h4>
                    {aside}
                </div>
            )}
            {children}
        </section>
    );
}

/** Two columns of a body: what matters, two thirds wide, beside what is said of it. */
export function Split({
    main,
    side,
}: {
    readonly main: ReactNode;
    readonly side: ReactNode;
}): ReactElement {
    return (
        <div className="ui-split">
            <div className="ui-main">{main}</div>
            <div className="ui-side">{side}</div>
        </div>
    );
}

/** One quiet paragraph. */
export function Words({ text }: { readonly text: string }): ReactElement {
    return <p className="ui-words">{text}</p>;
}

/** The tabs a body is cut in: the one picked is selected, and a press on another picks it. */
export function Tabs({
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
        <div aria-label={label} className="ui-tabs" role="tablist">
            {options.map((option, at) => (
                <button
                    aria-selected={at === picked}
                    className="ui-tab"
                    key={option}
                    onClick={() => {
                        pick(option, at);
                    }}
                    role="tab"
                    type="button"
                >
                    {option}
                </button>
            ))}
        </div>
    );
}

/**
 * The head of a thing shown inside a body: its mark, its name with the badge of its state, one sentence, and its
 * buttons at the end.
 */
export function Head({
    actions,
    badge,
    label,
    mark,
    says,
}: {
    readonly actions?: ReactNode;
    readonly badge?: ReactNode;
    readonly label: string;
    readonly mark: ReactNode;
    readonly says: string;
}): ReactElement {
    return (
        <div className="ui-head">
            <span className="ui-mark">{mark}</span>
            <div>
                <h3>
                    {label}
                    {badge}
                </h3>
                <p>{says}</p>
            </div>
            {actions === undefined ? undefined : <div className="ui-acts">{actions}</div>}
        </div>
    );
}

/**
 * A sheet over what it is asked about, which waits for an answer: what is asked, what an answer costs, a field
 * when something is typed, and its buttons. It takes the keyboard as it opens, its first field when it has one, so
 * Escape leaves it as a press beside it does.
 */
export function Sheet({
    actions,
    detail,
    field,
    leave,
    title,
}: {
    readonly actions: ReactNode;
    readonly detail: string;
    readonly field?: ReactNode;
    readonly leave: () => void;
    readonly title: string;
}): ReactElement {
    const sheet = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const asked = sheet.current;
        const first = asked?.querySelector<HTMLElement>('input, select, textarea');
        (first ?? asked)?.focus({ preventScroll: true });
    }, []);
    return (
        <div
            className="ui-veil"
            onClick={(event) => {
                if (event.target === event.currentTarget) {
                    leave();
                }
            }}
            onKeyDown={(event) => {
                if (event.key === 'Escape') {
                    leave();
                }
            }}
            role="presentation"
        >
            <div
                aria-label={title}
                aria-modal="true"
                className="ui-sheet"
                ref={sheet}
                role="dialog"
                tabIndex={-1}
            >
                <h4>{title}</h4>
                <p>{detail}</p>
                {field}
                <div className="ui-acts">{actions}</div>
            </div>
        </div>
    );
}

/**
 * A field one thing is picked in, of the `options` it is given, said to a reader of the screen by `label` and drawn
 * under its `caption`; while it has no option, it is closed and says `hint`, why. What was `refused` of it is said under
 * it, as a typed field says it.
 */
export function Choose({
    caption,
    hint,
    label,
    options,
    pick,
    picked,
    refused,
}: {
    readonly caption: string;
    readonly hint: string;
    readonly label: string;
    readonly options: readonly { readonly label: string; readonly value: string }[];
    readonly pick: (value: string) => void;
    readonly picked: string;
    readonly refused?: string;
}): ReactElement {
    return (
        <label className="ui-caption">
            <span>{caption}</span>
            <select
                {...(refused === undefined ? {} : { 'aria-invalid': true })}
                aria-label={label}
                className="ui-field"
                disabled={options.length === 0}
                onChange={(event) => {
                    pick(event.target.value);
                }}
                value={picked}
            >
                <option disabled value="">
                    {hint}
                </option>
                {options.map((option) => (
                    <option key={option.value} value={option.value}>
                        {option.label}
                    </option>
                ))}
            </select>
            {refused === undefined ? undefined : (
                <span className="ui-refused" role="alert">
                    {refused}
                </span>
            )}
        </label>
    );
}

/**
 * A field one line of text is typed in, said to a reader of the screen by `label`, and drawn under its `caption`
 * when it has one; what was `refused` of it, when something was, is said under it and to a reader of the screen.
 */
export function Field({
    caption,
    label,
    hint,
    refused,
    text,
    type,
}: {
    readonly caption?: string;
    readonly hint: string;
    readonly label: string;
    readonly refused?: string;
    readonly text: string;
    readonly type: (text: string) => void;
}): ReactElement {
    const input = (
        <input
            {...(refused === undefined ? {} : { 'aria-invalid': true })}
            aria-label={label}
            className="ui-field"
            onChange={(event) => {
                type(event.target.value);
            }}
            placeholder={hint}
            type="text"
            value={text}
        />
    );
    const said =
        refused === undefined ? undefined : (
            <span className="ui-refused" role="alert">
                {refused}
            </span>
        );
    if (caption === undefined) {
        return said === undefined ? (
            input
        ) : (
            <>
                {input}
                {said}
            </>
        );
    }
    return (
        <label className="ui-caption">
            <span>{caption}</span>
            {input}
            {said}
        </label>
    );
}
