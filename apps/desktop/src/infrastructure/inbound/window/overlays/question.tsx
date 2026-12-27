import { Dot } from '@spwn/components/graphite';
import type { ReactElement, ReactNode, RefObject } from 'react';

import type { Act } from '../../../../application/fleet/acts.ts';
import { usually } from '../../../../application/fleet/said.ts';
import type { Consequence, View } from '../../../../application/fleet/viewed.ts';
import { AS_TYPED } from '../parts/typed.ts';
import { Worded } from '../parts/worded.tsx';
import { CommandLine } from './command.tsx';
import type { Copy } from './copy.ts';
import { Drawing } from './drawing.tsx';
import { useVeil, Veiled } from './veil.tsx';
import type { Veil } from './veil.tsx';

function Consequences({
    items,
    meet,
}: {
    readonly items: readonly Consequence[];
    readonly meet: (consequence: Consequence) => void;
}): ReactNode {
    if (items.length === 0) {
        return null;
    }
    return (
        <ul className="conseq">
            {items.map((one, at) => (
                <li key={`${String(at)} ${one.text}`}>
                    {one.tone === undefined ? null : <Dot tone={one.tone} />}
                    <span>
                        <Worded said={one.text} />
                    </span>
                    {one.note === undefined ? null : <span className="vh-only">{one.note}</span>}
                    <span className="sp" />
                    {one.verb === undefined ? null : (
                        <button
                            className="btn sm"
                            onClick={() => {
                                meet(one);
                            }}
                            type="button"
                        >
                            {one.verb}
                        </button>
                    )}
                </li>
            ))}
        </ul>
    );
}

function Typed({
    act,
    field,
    setTyped,
    typed,
}: {
    readonly act: Act;
    readonly field: RefObject<HTMLInputElement | null>;
    readonly setTyped: (typed: string) => void;
    readonly typed: string;
}): ReactElement {
    const name = act.typed ?? '';
    return (
        <label className="fld">
            <span>
                {act.blocked ? (
                    'Resolve each line above first'
                ) : (
                    <>
                        Type{' '}
                        <b className="mono" style={{ color: 'var(--t1)' }}>
                            {name}
                        </b>{' '}
                        to confirm
                    </>
                )}
            </span>
            <input
                aria-label={`Type ${name} to confirm`}
                {...AS_TYPED}
                data-in="typed"
                disabled={act.blocked}
                onChange={(event) => {
                    setTyped(event.target.value);
                }}
                ref={field}
                value={typed}
            />
        </label>
    );
}

function Said({ act, veil }: { readonly act: Act; readonly veil: Veil }): ReactElement {
    const shown = veil.over(act.diagram === undefined ? act.body : act.sentence);
    return shown === '' ? (
        <p className="vh-only" id="sh-d">
            {veil.over(act.body)}
        </p>
    ) : (
        <p id="sh-d">{shown}</p>
    );
}

// value: how long this act took on this machine before, when enough of its runs are known.
function Usual({ act }: { readonly act: Act }): null | ReactElement {
    const said = usually(act.usual);
    return said === undefined ? null : <p className="hint">{said}</p>;
}

// invariant: steps said plainly keep the engine's exact words and the command one press away.
function Exact({
    act,
    copy,
    veil,
}: {
    readonly act: Act;
    readonly copy: Copy;
    readonly veil: Veil;
}): ReactElement {
    const command = (
        <>
            <CommandLine command={act.command} copy={copy} shown={veil.shown} />
            <Veiled veil={veil} />
        </>
    );
    if (act.exact === undefined) {
        return command;
    }
    return (
        <details className="exact">
            <summary className="lnk">Exact steps</summary>
            <ol className="conseq">
                {act.exact.map((step) => (
                    <li key={step}>
                        <span>{step}</span>
                    </li>
                ))}
            </ol>
            {act.file === undefined ? null : <p className="hint">From {act.file}</p>}
            {command}
        </details>
    );
}

// value: what a confirmation asks, once it is read: its words, what follows from it, and its exact command.
export function Question({
    act,
    copy,
    field,
    meet,
    setTyped,
    typed,
    view,
}: {
    readonly act: Act;
    readonly copy: Copy;
    readonly field: RefObject<HTMLInputElement | null>;
    readonly meet: (consequence: Consequence) => void;
    readonly setTyped: (typed: string) => void;
    readonly typed: string;
    readonly view: View;
}): ReactElement {
    const veil = useVeil(act.secret);
    return (
        <>
            {act.diagram === undefined ? null : <Drawing diagram={act.diagram} view={view} />}
            <Said act={act} veil={veil} />
            <Consequences items={act.consequences} meet={meet} />
            <Usual act={act} />
            {act.typed === undefined ? null : (
                <Typed act={act} field={field} setTyped={setTyped} typed={typed} />
            )}
            <Exact act={act} copy={copy} veil={veil} />
        </>
    );
}
