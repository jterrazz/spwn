import { useEffect, useRef, useState } from 'react';
import type { ReactElement } from 'react';

import { Icon } from '../../parts/icons.tsx';

// value: one level of the chain a value is resolved through, said by its name, with its value or none.
export type Link = { readonly name: string; readonly value: string | undefined };

// value: why a value is what it is: the chain of an extension's levels with the winner's index, or the Machinefile that
// value: declares it, with its value and the file and line that declare it.
export type Why =
    | { readonly chain: readonly Link[]; readonly kind: 'levels'; readonly winner: number }
    | {
          readonly declared: string;
          readonly kind: 'machinefile';
          readonly machinefile: string;
          readonly value: string;
      };

type At = { readonly x: number; readonly y: number };

// invariant: the popover sits under its opener, kept 8 px inside the window and 336 px from its right edge, as the
// demo places it.
export function placedUnder(opener: HTMLElement): At {
    const box = opener.getBoundingClientRect();
    return { x: Math.max(8, Math.min(globalThis.innerWidth - 336, box.left)), y: box.bottom + 4 };
}

function Body({ why }: { readonly why: Why }): ReactElement {
    if (why.kind === 'machinefile') {
        return (
            <>
                <h3>Why this value</h3>
                <p className="t2 small">
                    Declared by its Machinefile. Extensions do not change it.
                </p>
                <div className="chain">
                    <div className="won">
                        <span>{why.machinefile}</span>
                        <span>{why.value}</span>
                    </div>
                </div>
                <span className="mono t3">{why.declared}</span>
            </>
        );
    }
    return (
        <>
            <h3>Why this value</h3>
            <div className="chain">
                {why.chain.map((link, at) => (
                    <div className={at === why.winner ? 'won' : ''} key={link.name}>
                        <span>{link.name}</span>
                        <span>
                            {link.value === undefined || link.value === '' ? '—' : link.value}
                        </span>
                    </div>
                ))}
            </div>
        </>
    );
}

// invariant: Escape or a press beside the popover closes it, and the focus goes back to its opener.
export function WhyPopover({
    at,
    close,
    why,
}: {
    readonly at: At;
    readonly close: () => void;
    readonly why: Why;
}): ReactElement {
    useEffect(() => {
        const keyed = (event: KeyboardEvent): void => {
            if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                close();
            }
        };
        document.addEventListener('keydown', keyed, true);
        return () => {
            document.removeEventListener('keydown', keyed, true);
        };
    }, [close]);
    return (
        <>
            <div className="menubg" onClick={close} />
            <div
                aria-label="Why this value"
                className="pop enter"
                role="dialog"
                style={{ left: at.x, top: at.y }}
            >
                <Body why={why} />
            </div>
        </>
    );
}

// value: the origin of a value as a glyph: a file (its Machinefile), a stack (inherited from a level above), a pen
// value: (changed here); its word is its name and its tooltip, and a press opens the Why popover.
export function OriginGlyph({
    glyph,
    said,
    why,
}: {
    readonly glyph: 'file' | 'pen' | 'stack';
    readonly said: string;
    readonly why: Why;
}): ReactElement {
    const opener = useRef<HTMLButtonElement>(null);
    const [at, setAt] = useState<At | null>(null);
    const close = (): void => {
        setAt(null);
        opener.current?.focus();
    };
    return (
        <>
            <button
                aria-expanded={at !== null}
                aria-haspopup="dialog"
                aria-label={said}
                className={glyph === 'pen' ? 'og here' : 'og'}
                onClick={(event) => {
                    setAt(placedUnder(event.currentTarget));
                }}
                ref={opener}
                title={said}
                type="button"
            >
                <Icon name={glyph} />
            </button>
            {at === null ? null : <WhyPopover at={at} close={close} why={why} />}
        </>
    );
}
