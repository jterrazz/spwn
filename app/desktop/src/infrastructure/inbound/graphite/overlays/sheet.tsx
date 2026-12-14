import { Dot } from '@spwn/components/graphite';
import { useEffect, useRef } from 'react';
import type { ReactElement, ReactNode } from 'react';

import { Over } from './over.tsx';

// value: a sheet's frame: its scrim, the dialog with its body and its foot, and the control it focuses first.
export function Sheet({
    children,
    close,
    focus,
    foot,
    wide = false,
}: {
    readonly children: ReactNode;
    readonly close: () => void;
    readonly focus: string;
    readonly foot: ReactNode;
    readonly wide?: boolean;
}): ReactElement {
    const sheet = useRef<HTMLDivElement>(null);
    useEffect(() => {
        sheet.current?.querySelector<HTMLElement>(focus)?.focus();
    }, [focus]);
    return (
        <Over close={close}>
            <div
                aria-labelledby="sh-t"
                aria-modal="true"
                className={`sheet${wide ? ' wide' : ''} enter`}
                ref={sheet}
                role="dialog"
            >
                <div className="sbody">{children}</div>
                <div className="ft">{foot}</div>
            </div>
        </Over>
    );
}

export function Cancel({ close }: { readonly close: () => void }): ReactElement {
    return (
        <button className="btn" data-cancel="" onClick={close} type="button">
            Cancel
        </button>
    );
}

// value: the sentence a refused act leaves in place, a red dot before it, until the sheet is closed; never a toast.
export function Refused({ said }: { readonly said?: string | undefined }): ReactNode {
    if (said === undefined) {
        return null;
    }
    return (
        <p className="waiting" role="alert">
            <Dot tone="bad" />
            {said}
        </p>
    );
}
