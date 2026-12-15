import { Button } from '@spwn/components/graphite';
import { useEffect, useId, useRef, useState } from 'react';
import type { ReactElement, ReactNode } from 'react';

import { named } from '../../../../../application/gateway/shell.ts';
import { Arrowed } from './drawn.tsx';
import type { Stepped } from './drawn.tsx';
import type { Asked } from './guiding.ts';

// invariant: Local Network offers the one press its state calls for: the ask before any, which has macOS show its
// invariant: prompt, and again while that prompt may still be up; System Settings once macOS refused; and the way on
// invariant: once it let the app through, taken at once when a press of this step is what was let through.
function Reaching({ drawn, guiding, next }: Stepped): ReactElement {
    const { busy, press, walked } = drawn;
    const { found, waits } = walked.network;
    const ask = (): void => {
        press(guiding.reach, (ran) => {
            if (ran.kind === 'done') {
                next();
            }
        });
    };
    if (found === 'allowed') {
        return (
            <Button press={next} weight="primary">
                <Arrowed>Continue</Arrowed>
            </Button>
        );
    }
    if (found === 'refused') {
        return (
            <Button
                press={() => {
                    press(guiding.pane);
                }}
                weight="primary"
            >
                Open System Settings
            </Button>
        );
    }
    return (
        <Button disabled={busy || waits !== undefined} press={ask} weight="primary">
            {found === 'not-yet' ? 'Try again' : 'Allow Local Network'}
        </Button>
    );
}

// invariant: Ready opens the window, which finishes the Guide, and offers Permissions only while Local Network is
// invariant: missing.
function Opening({ drawn, finish }: Stepped): ReactElement {
    return (
        <>
            {drawn.walked.network.found === 'allowed' ? null : (
                <Button
                    press={() => {
                        finish('settings');
                    }}
                >
                    Open Permissions
                </Button>
            )}
            <Button
                press={() => {
                    finish();
                }}
                weight="primary"
            >
                <Arrowed>{named('Open Spwn', drawn.app)}</Arrowed>
            </Button>
        </>
    );
}

function Typed({
    type,
    typed,
    yes,
}: {
    readonly type: (typed: string) => void;
    readonly typed: string;
    readonly yes: () => void;
}): ReactElement {
    return (
        <input
            aria-label="Type the name to confirm"
            autoComplete="off"
            onChange={(event) => {
                type(event.target.value);
            }}
            onKeyDown={(event) => {
                if (event.key === 'Enter') {
                    yes();
                }
            }}
            spellCheck={false}
            value={typed}
        />
    );
}

// invariant: the setup of the account runs only on the owner's word (ADR-023): its press draws the question its
// invariant: declaration asks, Cancel or Escape leaves it and makes nothing, and its verb answers the yes, or the name
// invariant: typed where a name is asked, kept closed until one is.
function Asking({
    asks,
    cancel,
    stepped,
}: {
    readonly asks: Asked;
    readonly cancel: () => void;
    readonly stepped: Stepped;
}): ReactElement {
    const { drawn, guiding } = stepped;
    const [typed, type] = useState('');
    const [title, said] = [useId(), useId()];
    const first = useRef<HTMLDivElement>(null);
    useEffect(() => {
        first.current?.querySelector<HTMLElement>('input, .btn.pri')?.focus();
    }, []);
    const ready = !drawn.busy && (asks.kind === 'yes' || typed !== '');
    const yes = (): void => {
        if (ready) {
            drawn.press(
                async () =>
                    await guiding.own(
                        asks.kind === 'yes' ? { kind: 'yes' } : { kind: 'typed', name: typed },
                    ),
            );
        }
    };
    return (
        <div
            aria-describedby={said}
            aria-labelledby={title}
            className="gd-ask"
            onKeyDown={(event) => {
                if (event.key === 'Escape') {
                    cancel();
                }
            }}
            ref={first}
            role="alertdialog"
        >
            <div className="gd-ask-q">
                <b id={title}>{asks.title}</b>
                <p id={said}>{[asks.detail, asks.loses].filter((one) => one !== '').join(' ')}</p>
                {asks.kind === 'name' ? <Typed type={type} typed={typed} yes={yes} /> : null}
            </div>
            <div className="gd-ft">
                <span className="sp" />
                <Button press={cancel} weight="quiet">
                    Cancel
                </Button>
                <Button disabled={!ready} press={yes} weight="primary">
                    {asks.verb}
                </Button>
            </div>
        </div>
    );
}

function Acts(stepped: Stepped & { readonly ask: () => void }): ReactNode {
    const { ask, drawn, guiding, next, save, step } = stepped;
    const { busy, press, walked } = drawn;
    if (step === 'reach') {
        return <Reaching {...stepped} />;
    }
    if (step === 'ready') {
        return <Opening {...stepped} />;
    }
    if (step === 'machines' && walked.machines?.made === false) {
        return (
            <Button
                disabled={busy}
                press={() => {
                    if (walked.machines?.asks === undefined) {
                        press(async () => await guiding.own());
                    } else {
                        ask();
                    }
                }}
                weight="primary"
            >
                Set up
            </Button>
        );
    }
    return (
        <Button disabled={busy} press={step === 'name' ? save : next} weight="primary">
            <Arrowed>Continue</Arrowed>
        </Button>
    );
}

/**
 * The foot of a step: Back as text past the first, Skip before the last, and the one press the step calls for; in its
 * place, the question an act asks once it is pressed, until it is answered or left.
 */
export function Foot(stepped: Stepped & { readonly back: (() => void) | undefined }): ReactElement {
    const { back, drawn, next, step } = stepped;
    const [asking, setAsking] = useState(false);
    const { machines } = drawn.walked;
    if (asking && step === 'machines' && machines?.made === false && machines.asks !== undefined) {
        return (
            <Asking
                asks={machines.asks}
                cancel={() => {
                    setAsking(false);
                }}
                stepped={stepped}
            />
        );
    }
    return (
        <div className="gd-ft">
            {back === undefined ? null : (
                <Button press={back} weight="quiet">
                    <span aria-hidden="true">←</span> Back
                </Button>
            )}
            <span className="sp" />
            {step === 'ready' ? null : (
                <Button press={next} weight="quiet">
                    Skip
                </Button>
            )}
            <Acts
                {...stepped}
                ask={() => {
                    setAsking(true);
                }}
            />
        </div>
    );
}
