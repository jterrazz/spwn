import type { KeyboardEvent, ReactElement, ReactNode } from 'react';

const FILLS = { flex: 1, minWidth: 0 } as const;

export function PageHead({
    actions,
    sub,
    tile,
    title,
}: {
    readonly actions?: ReactNode;
    readonly sub?: ReactNode;
    readonly tile?: ReactNode;
    readonly title: ReactNode;
}): ReactElement {
    return (
        <header className="ph">
            {tile === undefined ? null : <span className="htile">{tile}</span>}
            <div style={FILLS}>
                <h1>{title}</h1>
                {sub === undefined ? null : <p>{sub}</p>}
            </div>
            {actions === undefined ? null : <div className="acts">{actions}</div>}
        </header>
    );
}

// invariant: ↑ and ↓ move between the rows of one card that open something, and nothing else moves.
function between(event: KeyboardEvent<HTMLDivElement>): void {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
        return;
    }
    const rows = [
        ...event.currentTarget.querySelectorAll<HTMLButtonElement>('button.row, button.nbtn'),
    ];
    const at = event.target instanceof HTMLButtonElement ? rows.indexOf(event.target) : -1;
    if (at < 0) {
        return;
    }
    const next = rows[at + (event.key === 'ArrowDown' ? 1 : -1)];
    if (next !== undefined) {
        event.preventDefault();
        next.focus();
    }
}

export function Section({
    action,
    bare = false,
    children,
    description,
    id,
    pad = false,
    title,
}: {
    readonly action?: ReactNode;
    readonly bare?: boolean;
    readonly children: ReactNode;
    readonly description?: ReactNode;
    readonly id?: string | undefined;
    readonly pad?: boolean;
    readonly title: ReactNode;
}): ReactElement {
    return (
        <section className={bare ? 'sx bare' : 'sx'} id={id}>
            <div className="sxh">
                <div className="tt">
                    <h2>{title}</h2>
                    {description === undefined ? null : <p>{description}</p>}
                </div>
                {action === undefined ? null : <div className="acts">{action}</div>}
            </div>
            {bare ? (
                children
            ) : (
                <div className={pad ? 'blk pad' : 'blk'} onKeyDown={between}>
                    {children}
                </div>
            )}
        </section>
    );
}

export function Row({
    children,
    open,
    two = false,
}: {
    readonly children: ReactNode;
    readonly open?: (() => void) | undefined;
    readonly two?: boolean;
}): ReactElement {
    const lines = two ? ' two' : '';
    if (open === undefined) {
        return <div className={`row${lines}`}>{children}</div>;
    }
    return (
        <button className={`row go${lines}`} onClick={open} type="button">
            {children}
        </button>
    );
}

export function RowText({
    detail,
    title,
}: {
    readonly detail?: ReactNode;
    readonly title: ReactNode;
}): ReactElement {
    return (
        <span className="tx">
            <b>{title}</b>
            {detail === undefined ? null : <span>{detail}</span>}
        </span>
    );
}
