import { useState } from 'react';
import type { ReactElement, ReactNode } from 'react';

import { useOverlays } from '../../overlays/overlaid.tsx';
import { useSheet } from '../extensions/source.tsx';
import { placedUnder, WhyPopover } from '../extensions/why.tsx';
import type { Why as Said } from '../extensions/why.tsx';

// value: what a setting's origin glyph asks the Why popover to say: the Machinefile that declares it, the
// value: value it expects and the file and line.
export type Why = {
    readonly declared: string;
    readonly expected: string;
    readonly machinefile: string;
};

// value: the overlays this tab opens: the Machinefile change sheet of the window's overlays, and the Why popover of the
// value: extensions' tabs; each is handed the element that opened it, to return the focus there.
export type Openers = {
    readonly change: (machine: string, opener: HTMLElement) => void;
    readonly why: (why: Why, opener: HTMLElement) => void;
};

type Popped = { readonly at: { readonly x: number; readonly y: number }; readonly why: Said };

function saidOf(why: Why): Said {
    return {
        declared: why.declared,
        kind: 'machinefile',
        machinefile: why.machinefile,
        value: why.expected,
    };
}

function Styled({ children }: { readonly children: ReactNode }): ReactElement {
    useSheet();
    return <>{children}</>;
}

// invariant: the extensions' sheet is put in the document's head only once their popover is drawn, so that
// invariant: the tab alone draws with its own.
export function useOpeners(): { readonly drawn: ReactNode; readonly openers: Openers } {
    const overlays = useOverlays();
    const [popped, setPopped] = useState<null | (Popped & { readonly opener: HTMLElement })>(null);
    const openers: Openers = {
        change: (machine, opener) => {
            overlays.machinefile(machine, opener);
        },
        why: (why, opener) => {
            setPopped({ at: placedUnder(opener), opener, why: saidOf(why) });
        },
    };
    const drawn =
        popped === null ? null : (
            <Styled>
                <WhyPopover
                    at={popped.at}
                    close={() => {
                        setPopped(null);
                        popped.opener.focus();
                    }}
                    why={popped.why}
                />
            </Styled>
        );
    return { drawn, openers };
}
