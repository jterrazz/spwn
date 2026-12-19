import { useEffect, useRef } from 'react';
import type { ReactElement, ReactNode } from 'react';

import type { Tone } from './blocks.tsx';

/**
 * One row of a list drawn over a page: its `key`, its mark, its label and what is said beside it, whether it is the
 * current one, its press.
 */
export type Row = {
    readonly aside?: string;
    readonly current: boolean;
    readonly key: string;
    readonly label: string;
    readonly mark: ReactNode;
    readonly press: () => void;
};

function Rows({
    current,
    rows,
}: {
    readonly current: 'page' | 'step';
    readonly rows: readonly Row[];
}): ReactElement {
    return (
        <>
            {rows.map((row) => (
                <button
                    aria-current={row.current ? current : undefined}
                    className="ui-row"
                    key={row.key}
                    onClick={row.press}
                    title={row.label}
                    type="button"
                >
                    {row.mark}
                    <span>
                        {row.label}
                        {row.aside === undefined ? undefined : <small>{row.aside}</small>}
                    </span>
                </button>
            ))}
        </>
    );
}

/**
 * Find, drawn over the window, which it dims: a field, and under it the rows whose name holds what is typed, the
 * first one chosen. Enter opens the chosen one; Escape, or a press beside it, leaves.
 */
export function Find({
    leave,
    rows,
    text,
    type,
}: {
    readonly leave: () => void;
    readonly rows: readonly Row[];
    readonly text: string;
    readonly type: (text: string) => void;
}): ReactElement {
    const field = useRef<HTMLInputElement>(null);
    useEffect(() => {
        field.current?.focus({ preventScroll: true });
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
            <div aria-label="Pages found" className="ui-pop ui-find" role="dialog">
                <input
                    aria-label="Find"
                    className="ui-find-field"
                    onChange={(event) => {
                        type(event.target.value);
                    }}
                    onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                            rows.at(0)?.press();
                        }
                    }}
                    placeholder="Find a machine, a page, a plugin"
                    ref={field}
                    type="text"
                    value={text}
                />
                <div className="ui-pop-list">
                    {rows.length === 0 ? (
                        <p className="ui-pop-none">Nothing is named like that.</p>
                    ) : (
                        <Rows current="page" rows={rows} />
                    )}
                </div>
            </div>
        </div>
    );
}

/**
 * A walk drawn over the window, which it dims and blurs: the list of its steps under its title, each marked by the
 * tone it was left in, beside the step it is on: what is needed of it, its name, what it says and the detail of
 * it, its state or its field, its buttons, and what is said of the whole walk under them.
 */
export function Guide({
    actions,
    detail,
    foot,
    label,
    needed,
    says,
    state,
    steps,
    title,
}: {
    readonly actions: ReactNode;
    readonly detail: string;
    readonly foot: string;
    readonly label: string;
    readonly needed: string;
    readonly says: string;
    readonly state: ReactNode;
    readonly steps: readonly (Omit<Row, 'mark'> & { readonly tone: Tone | undefined })[];
    readonly title: string;
}): ReactElement {
    return (
        <div className="ui-veil ui-dim">
            <div aria-label={title} className="ui-guide" role="dialog">
                <div className="ui-guide-rail">
                    <div className="ui-cap">
                        <span>{title}</span>
                    </div>
                    <Rows
                        current="step"
                        rows={steps.map((step) => ({
                            ...step,
                            mark: <span className="ui-pip" data-tone={step.tone} />,
                        }))}
                    />
                </div>
                <div className="ui-guide-step">
                    <span className="ui-quiet">{needed}</span>
                    <h4>{label}</h4>
                    <p className="ui-lead">{says}</p>
                    <p>{detail}</p>
                    {state}
                    <div className="ui-acts">{actions}</div>
                    <small>{foot}</small>
                </div>
            </div>
        </div>
    );
}

/**
 * A list that drops over the page from the top bar, in groups, each under its title and the count of its rows. A
 * press beside it, or Escape, leaves it.
 */
export function Dropped({
    groups,
    label,
    leave,
}: {
    readonly groups: readonly { readonly rows: readonly Row[]; readonly title: string }[];
    readonly label: string;
    readonly leave: () => void;
}): ReactElement {
    return (
        <div
            className="ui-veil ui-clear"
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
            <div aria-label={label} className="ui-pop" role="dialog">
                <div className="ui-pop-list">
                    {groups.map((group) => (
                        <div className="ui-pop-group" key={group.title}>
                            <div className="ui-cap">
                                <span>{group.title}</span>
                                <span>{group.rows.length}</span>
                            </div>
                            <Rows current="page" rows={group.rows} />
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
