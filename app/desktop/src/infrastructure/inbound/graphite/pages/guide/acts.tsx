import { Button } from '@spwn/components/graphite';
import type { ReactElement, ReactNode } from 'react';

import { named } from '../../../../../application/gateway/shell.ts';
import { Arrowed } from './drawn.tsx';
import type { Stepped } from './drawn.tsx';

// invariant: Local Network offers the one press its state calls for: the try before any, System Settings once macOS
// invariant: refused, and the way on once it let the app through.
function Reaching({ drawn, guiding, next }: Stepped): ReactElement {
    const { busy, press, walked } = drawn;
    const { found, waits } = walked.network;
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
        <Button
            disabled={busy || waits !== undefined}
            press={() => {
                press(guiding.reach);
            }}
            weight="primary"
        >
            Allow Local Network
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

function Acts(stepped: Stepped): ReactNode {
    const { drawn, guiding, next, save, step } = stepped;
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
                    press(guiding.own);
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

/** The foot of a step: Back as text past the first, Skip before the last, and the one press the step calls for. */
export function Foot(stepped: Stepped & { readonly back: (() => void) | undefined }): ReactElement {
    const { back, next, step } = stepped;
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
            <Acts {...stepped} />
        </div>
    );
}
