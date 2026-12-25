import { createContext, useContext, useEffect } from 'react';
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

type Dating = {
    readonly aged: Aged | undefined;
    // value: the page draws the list, and says its age itself.
    readonly claim: () => () => void;
};

const nothing = (): undefined => undefined;

export const DatingGiven = createContext<Dating>({ aged: undefined, claim: () => nothing });

// value: the age of the list in one line, after what the line already says.
export function AgedLine({
    aged,
    children,
    isDrawn,
}: {
    readonly aged: Aged | undefined;
    readonly children?: ReactNode;
    readonly isDrawn: boolean;
}): ReactNode {
    const { clock } = usePage();
    const words = aged === undefined ? [] : agedWords(aged.read, clock(), isDrawn);
    if (aged === undefined || words.length === 0) {
        return children;
    }
    const said = words.join(' · ');
    return (
        <span className={children === undefined ? 'dated alone' : 'dated'}>
            {children === undefined ? null : <span className="first">{children}</span>}
            <span className="said" role="status" title={said}>
                {children === undefined ? capital(said) : ` · ${said}`}
            </span>
            {aged.retry === undefined ? null : (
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

// invariant: the line under a title says how old the list is, and nothing on the page moves when it stops saying it.
export function Dated({ children }: { readonly children?: ReactNode }): ReactElement {
    const { aged, claim } = useContext(DatingGiven);
    useEffect(claim, [claim]);
    return (
        <AgedLine aged={aged} isDrawn>
            {children}
        </AgedLine>
    );
}
