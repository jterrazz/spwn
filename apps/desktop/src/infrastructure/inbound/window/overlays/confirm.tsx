import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactElement, RefObject } from 'react';

import type { Act } from '../../../../application/fleet/acts.ts';
import type { Answer } from '../../../../application/fleet/gateway.ts';
import { list, placed } from '../../../../application/fleet/viewed.ts';
import type { Consequence, View } from '../../../../application/fleet/viewed.ts';
import { Keycap } from './command.tsx';
import type { Copy } from './copy.ts';
import { goneIn } from './naming.ts';
import { Refused } from './notice.tsx';
import { Over } from './over.tsx';
import { Question } from './question.tsx';
import { Reading } from './sheet.tsx';

type Refs = {
    readonly cancel: RefObject<HTMLButtonElement | null>;
    readonly dialog: RefObject<HTMLDivElement | null>;
    readonly field: RefObject<HTMLInputElement | null>;
    readonly verb: RefObject<HTMLButtonElement | null>;
};

// invariant: only a machine of this Mac that was there when its question opened is said gone, once none asked about is left.
function useGone({ call }: Act, view: View): boolean {
    const [asked] = useState(() =>
        ['machine', 'name', 'names']
            .flatMap((key) => list(call, key))
            .filter((id) => {
                const { device, machine } = placed(view, id);
                return device?.local === true && machine !== undefined;
            }),
    );
    return (
        call.name.startsWith('machines.') &&
        asked.length > 0 &&
        asked.every((id) => goneIn(view, id))
    );
}

// value: where a confirmation puts the focus: the sheet itself while it is read, then the name field when one is asked,
// value: Cancel on what is dangerous or closed, the verb otherwise, unless the owner moved it meanwhile.
function useFirstFocus(act: Act, reading: boolean, isGone: boolean, refs: Refs): void {
    const asks = act.typed !== undefined && !act.blocked;
    const guarded = act.danger || 'waits' in act.command;
    const first = asks ? refs.field : guarded ? refs.cancel : refs.verb;
    useEffect(() => {
        const dialog = refs.dialog.current;
        const moved = document.activeElement !== dialog && dialog?.contains(document.activeElement);
        if (reading) {
            dialog?.focus();
        } else if (isGone) {
            refs.cancel.current?.focus();
        } else if (moved !== true) {
            first.current?.focus();
        }
    }, [first, isGone, reading, refs]);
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
    closed: boolean,
    answer: (answer: Answer | undefined) => void,
): { readonly cancel: () => void; readonly ready: boolean; readonly yes: () => void } {
    const ready =
        !closed &&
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
    const cancel = useRef<HTMLButtonElement>(null);
    const dialog = useRef<HTMLDivElement>(null);
    const field = useRef<HTMLInputElement>(null);
    const verb = useRef<HTMLButtonElement>(null);
    return useMemo(() => ({ cancel, dialog, field, verb }), []);
}

const READING = (
    <div id="sh-d">
        <Reading>Reading what it would do…</Reading>
    </div>
);

const GONE = (
    <div id="sh-d">
        <Refused said="This machine is gone." />
    </div>
);

// value: a command that ends in a yes, read to its last word; any other is drawn on one line, cut where the sheet ends.
function isWhole({ command }: Act): true | undefined {
    return 'line' in command && command.line.endsWith(' --yes') ? true : undefined;
}

// invariant: nothing runs before the owner confirms: Escape and Cancel answer nothing; Enter confirms what is
// invariant: not dangerous; a dangerous act with a name to type keeps its verb closed, and Enter dead, until the name
// invariant: matches; a blocked act keeps both closed; a dangerous act with no name to type has no ↵ and focuses Cancel.
// invariant: while what it asks is read, it says so and only Cancel answers.
export function Confirmation({
    act,
    answer,
    copy,
    meet,
    reading = false,
    view,
}: {
    readonly act: Act;
    readonly answer: (answer: Answer | undefined) => void;
    readonly copy: Copy;
    readonly meet: (consequence: Consequence) => void;
    readonly reading?: boolean;
    readonly view: View;
}): ReactElement {
    const [typed, setTyped] = useState('');
    const refs = useRefs();
    const isGone = useGone(act, view);
    const { cancel, ready, yes } = answering(act, typed, reading || isGone, answer);
    useFirstFocus(act, reading, isGone, refs);
    return (
        <Over
            close={cancel}
            reading={reading}
            submit={ready && (!act.danger || act.typed !== undefined) ? yes : undefined}
        >
            <div
                aria-describedby="sh-d"
                aria-labelledby="sh-t"
                aria-modal="true"
                className="sheet enter"
                data-whole={isWhole(act)}
                ref={refs.dialog}
                role="alertdialog"
                tabIndex={-1}
            >
                <div className="sbody">
                    <h2 id="sh-t">{act.title}</h2>
                    {reading ? (
                        READING
                    ) : isGone ? (
                        GONE
                    ) : (
                        <Question
                            act={act}
                            copy={copy}
                            field={refs.field}
                            meet={meet}
                            setTyped={setTyped}
                            typed={typed}
                            view={view}
                        />
                    )}
                </div>
                <Foot act={act} cancel={cancel} ready={ready} refs={refs} yes={yes} />
            </div>
        </Over>
    );
}
