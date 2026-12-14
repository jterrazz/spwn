import type { ReactElement, ReactNode } from 'react';

export function AsOf({
    at,
    children,
}: {
    readonly at: string;
    readonly children: ReactNode;
}): ReactElement {
    return (
        <span className="asof">
            <span className="asv">{children}</span> <span className="mono t3">{`as of ${at}`}</span>
        </span>
    );
}
