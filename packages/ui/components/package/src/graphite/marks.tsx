import type { ReactElement, ReactNode } from 'react';

export type Tone = 'bad' | 'busy' | 'off' | 'ok' | 'warn';

// value: a state's dot; `ripple` draws one ring leaving it, once, for what has just settled (a spawn just done).
export function Dot({
    ripple = false,
    tone,
}: {
    readonly ripple?: boolean;
    readonly tone?: Tone | undefined;
}): ReactElement {
    return (
        <i aria-hidden="true" className={ripple ? 'dot ripple' : 'dot'} data-tone={tone ?? ''} />
    );
}

export function Chip({
    children,
    press,
    solid = false,
}: {
    readonly children: ReactNode;
    readonly press?: (() => void) | undefined;
    readonly solid?: boolean;
}): ReactElement {
    const className = solid ? 'chip solid' : 'chip';
    if (press === undefined) {
        return <span className={className}>{children}</span>;
    }
    return (
        <button className={className} onClick={press} type="button">
            {children}
        </button>
    );
}

export function Tag({
    name,
    press,
}: {
    readonly name: string;
    readonly press: () => void;
}): ReactElement {
    return (
        <button className="tag" onClick={press} type="button">
            {name}
        </button>
    );
}

export function Count({ label, n }: { readonly label: string; readonly n: number }): ReactElement {
    return (
        <span className="cnt" title={label}>
            {n}
        </span>
    );
}

export function Toast({ children }: { readonly children: ReactNode }): ReactElement {
    return (
        <div className="toast">
            <Dot tone="ok" />
            {children}
        </div>
    );
}
