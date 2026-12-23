import type { ReactElement, ReactNode } from 'react';

// value: facts on one line, a dot between two. Each stays whole while there is room for it.
// invariant: a line that wraps neither starts nor ends with a dot, for the dot at its start falls in a margin that is cut.
export function Dots({
    parts,
}: {
    readonly parts: readonly (readonly [key: string, said: ReactNode])[];
}): ReactElement {
    return (
        <span className="dots">
            <span>
                {parts.map(([key, said], at) => (
                    <span key={key}>
                        {at === 0 ? null : <i>{' · '}</i>}
                        {said}
                    </span>
                ))}
            </span>
        </span>
    );
}
