import { Dot } from '@spwn/components/graphite';
import { useEffect, useRef, useState } from 'react';
import type { ReactElement, ReactNode, RefObject } from 'react';

import type { Act } from '../../../../application/fleet/acts.ts';
import type { Answer } from '../../../../application/fleet/gateway.ts';
import { usually } from '../../../../application/fleet/said.ts';
import type { Consequence, View } from '../../../../application/fleet/viewed.ts';
import { CommandLine, Keycap } from './command.tsx';
import type { Copy } from './copy.ts';
import { Drawing } from './drawing.tsx';
import { Over } from './over.tsx';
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
                    <span>{one.text}</span>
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
                autoComplete="off"
                data-in="typed"
                disabled={act.blocked}
                onChange={(event) => {
                    setTyped(event.target.value);
                }}
                ref={field}
                spellCheck={false}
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

type Refs = {
    readonly cancel: RefObject<HTMLButtonElement | null>;
    readonly field: RefObject<HTMLInputElement | null>;
    readonly verb: RefObject<HTMLButtonElement | null>;
};

// value: where a confirmation puts the focus: the name field when one is asked, Cancel on what is dangerous or
// value: closed, the verb otherwise.
function useFirstFocus(act: Act, refs: Refs): void {
    const closed = 'waits' in act.command;
    const asks = act.typed !== undefined && !act.blocked;
    useEffect(() => {
        if (asks) {
            refs.field.current?.focus();
        } else if (act.danger || closed) {
            refs.cancel.current?.focus();
        } else {
            refs.verb.current?.focus();
        }
    }, [asks, act.danger, closed, refs]);
}

function Foot({
    act,
    cancel,
    ready,
    refs,
    yes,
}: {
    readonly act: Act;
    readonly cancel: () => void;
    readonly ready: boolean;
    readonly refs: Refs;
    readonly yes: () => void;
}): ReactElement {
    return (
        <div className="ft">
            <button className="btn" onClick={cancel} ref={refs.cancel} type="button">
                <Keycap>esc</Keycap>Cancel
            </button>
            <button
                className={`btn ${act.danger ? 'dng' : 'pri'}`}
                disabled={!ready}
                onClick={yes}
                ref={refs.verb}
                type="button"
            >
                {!act.danger || act.typed !== undefined ? <Keycap>↵</Keycap> : null}
                {act.verb}
            </button>
        </div>
    );
}

// value: what the owner's keys answer: the yes once nothing closes the verb, with the name typed when one is asked.
function answering(
    act: Act,
    typed: string,
    answer: (answer: Answer | undefined) => void,
): { readonly cancel: () => void; readonly ready: boolean; readonly yes: () => void } {
    const ready =
        !act.blocked &&
        !('waits' in act.command) &&
        (act.typed === undefined || typed === act.typed);
    return {
        cancel: () => {
            answer(undefined);
        },
        ready,
        yes: () => {
            if (ready) {
                answer(act.typed === undefined ? { kind: 'yes' } : { kind: 'typed', name: typed });
            }
        },
    };
}

function useRefs(): Refs {
    return {
        cancel: useRef<HTMLButtonElement>(null),
        field: useRef<HTMLInputElement>(null),
        verb: useRef<HTMLButtonElement>(null),
    };
}

// invariant: nothing runs before the owner confirms (ADR-023): Escape and Cancel answer nothing; Enter confirms what is
// invariant: not dangerous; a dangerous act with a name to type keeps its verb closed, and Enter dead, until the name
// invariant: matches; a blocked act keeps both closed; a dangerous act with no name to type has no ↵ and focuses Cancel.
export function Confirmation({
    act,
    answer,
    copy,
    meet,
    view,
}: {
    readonly act: Act;
    readonly answer: (answer: Answer | undefined) => void;
    readonly copy: Copy;
    readonly meet: (consequence: Consequence) => void;
    readonly view: View;
}): ReactElement {
    const [typed, setTyped] = useState('');
    const refs = useRefs();
    const veil = useVeil(act.secret);
    const { cancel, ready, yes } = answering(act, typed, answer);
    useFirstFocus(act, refs);
    return (
        <Over
            close={cancel}
            keyed={(event) => {
                if (event.key === 'Enter' && event.target === refs.field.current) {
                    event.preventDefault();
                    yes();
                }
            }}
        >
            <div
                aria-describedby="sh-d"
                aria-labelledby="sh-t"
                aria-modal="true"
                className="sheet enter"
                data-rule-warning={act.call.ruleNeedsYes}
                role="alertdialog"
            >
                <div className="sbody">
                    <h2 id="sh-t">{act.title}</h2>
                    {act.diagram === undefined ? null : (
                        <Drawing diagram={act.diagram} view={view} />
                    )}
                    <Said act={act} veil={veil} />
                    <Consequences items={act.consequences} meet={meet} />
                    <Usual act={act} />
                    {act.typed === undefined ? null : (
                        <Typed act={act} field={refs.field} setTyped={setTyped} typed={typed} />
                    )}
                    <Exact act={act} copy={copy} veil={veil} />
                </div>
                <Foot act={act} cancel={cancel} ready={ready} refs={refs} yes={yes} />
            </div>
        </Over>
    );
}
