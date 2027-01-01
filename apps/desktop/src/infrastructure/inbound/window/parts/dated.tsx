import { createContext, useContext } from 'react';
import type { ReactElement, ReactNode } from 'react';

import type { Read } from '../../../../application/fleet/read.ts';
import { capital } from '../../../../application/fleet/said.ts';
import { usePage } from '../shell/context.tsx';
import { agedWords } from '../shell/stale.tsx';

export type Aged = {
    readonly again: string;
    readonly read: Read<unknown>;
    readonly retry: (() => void) | undefined;
};

export const DatingGiven = createContext<Aged | undefined>(undefined);

// value: the age of a list in one line, after what the line already says, or alone.
function Line({
    children,
    said,
}: {
    readonly children?: ReactNode;
    readonly said: readonly string[];
}): ReactNode {
    const aged = useContext(DatingGiven);
    const words = said.join(' · ');
    if (words === '') {
        return children;
    }
    return (
        <span className={children === undefined ? 'dated alone' : 'dated'}>
            {children === undefined ? null : <span className="first">{children}</span>}
            <span className="said" role="status" title={words}>
                {children === undefined ? capital(words) : ` · ${words}`}
            </span>
            {aged?.retry === undefined ? null : (
                <>
                    <span className="said">{' · '}</span>
                    <button className="lnk" onClick={aged.retry} type="button">
                        {aged.again}
                    </button>
                </>
            )}
        </span>
    );
}

function useWords(isDrawn: boolean): readonly string[] {
    const { clock } = usePage();
    const aged = useContext(DatingGiven);
    return aged === undefined ? [] : agedWords(aged.read, clock(), isDrawn);
}

// invariant: the line under a title says how old the list is, and nothing on the page moves when it stops saying it.
export function Dated({ children }: { readonly children?: ReactNode }): ReactElement {
    return <Line said={useWords(true)}>{children}</Line>;
}

// invariant: a page that does not draw the list says under its title, below what stands there, how old its own read is
// invariant: and that the engine does not answer. The line lies in a space kept empty, so nothing moves.
export function Cut({
    children,
    date,
}: {
    readonly children?: ReactNode;
    readonly date?: string | undefined;
}): ReactElement {
    const words = useWords(false);
    const line = <Line said={date === undefined ? words : [date, ...words]} />;
    return children === undefined ? (
        line
    ) : (
        <>
            <span className="first">{children}</span>
            {line}
        </>
    );
}

// invariant: keep the explanatory line's footprint when a read becomes stale.
export function ReadCaption({
    children,
    isDrawn,
}: {
    readonly children: ReactNode;
    readonly isDrawn: boolean;
}): ReactElement {
    return (
        <p className="sp-caption read-caption">
            <span>{children}</span>
            <Line said={useWords(isDrawn)} />
        </p>
    );
}
