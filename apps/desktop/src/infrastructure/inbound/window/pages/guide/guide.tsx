import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, ReactElement, RefObject } from 'react';

import { named } from '../../../../../application/gateway/shell.ts';
import type { Begin } from '../../../../../application/gateway/work.ts';
import { address } from '../../../../../application/routes/route.ts';
import { Ghost } from '../../parts/ghost.tsx';
import { trapped } from '../../shell/drawer.ts';
import { Foot } from './acts.tsx';
import type { Drawn, Stepped } from './drawn.tsx';
import type { Guiding, Walked } from './guiding.ts';
import { Answered, Middle } from './steps.tsx';
import { FOOT, headOf, LABEL, poseOf, stepsOf } from './walk.ts';
import type { Head, Step } from './walk.ts';
import { useNaming, useVeil, useWalked, useWalking } from './walking.ts';
import type { Walking } from './walking.ts';

import sheet from './guide.css?inline';
import sizes from './sizes.css?inline';

// invariant: the dots are the only progress: one per step, the current one wide, and a press goes back to a step
// invariant: already walked, never ahead.
function Dots({
    at,
    go,
    steps,
}: {
    readonly at: number;
    readonly go: (to: number) => void;
    readonly steps: readonly Step[];
}): ReactElement {
    return (
        <div
            aria-label={`Step ${String(at + 1)} of ${String(steps.length)}`}
            className="gd-dots"
            role="group"
        >
            {steps.map((step, place) => (
                <button
                    aria-current={place === at ? 'step' : undefined}
                    aria-label={LABEL[step]}
                    disabled={place > at}
                    key={step}
                    onClick={() => {
                        go(place);
                    }}
                    type="button"
                    {...(place <= at ? { 'data-on': '' } : {})}
                />
            ))}
        </div>
    );
}

// invariant: the ghost carries the name of this device as it is typed, asleep until Ready.
function Who({ drawn, step }: { readonly drawn: Drawn; readonly step: Step }): ReactElement {
    const pose = poseOf(step, drawn.walked);
    return (
        <div className={pose === 'breath' ? 'gd-who awake' : 'gd-who'}>
            <span className="gd-zz">
                <Ghost pose={pose} size={64} />
                {pose === 'sleep' ? (
                    <>
                        <i>z</i>
                        <i>z</i>
                    </>
                ) : null}
            </span>
            <b>{drawn.name}</b>
        </div>
    );
}

// invariant: a step is announced by the focus its question takes each time the walk moves.
function Question({
    head,
    heading,
}: {
    readonly head: Head;
    readonly heading: RefObject<HTMLHeadingElement | null>;
}): ReactElement {
    return (
        <div className="gd-head">
            {head.need === undefined ? null : <span className="gd-need">{head.need}</span>}
            <h1 ref={heading} tabIndex={-1}>
                {head.title}
            </h1>
            <p>{head.said}</p>
        </div>
    );
}

type Sheeted = {
    readonly close: (to?: 'settings') => void;
    readonly guiding: Guiding;
    readonly walked: Walked;
    readonly walking: Walking;
};

function Sheet({ close, guiding, walked, walking }: Sheeted): ReactElement {
    const { app } = guiding;
    const { go, press } = walking;
    const naming = useNaming(guiding, walked.name, press);
    const heading = useRef<HTMLHeadingElement>(null);
    const steps = stepsOf(walked);
    const at = Math.min(walking.at, steps.length - 1);
    const step = steps[at] ?? 'ready';
    useEffect(() => {
        heading.current?.focus({ preventScroll: true });
    }, [step]);
    const next = (): void => {
        go(at + 1);
    };
    const drawn: Drawn = {
        app,
        busy: walking.busy,
        name: naming.name,
        press,
        ran: walking.ran,
        type: naming.type,
        walked,
    };
    const stepped: Stepped = {
        drawn,
        finish: close,
        guiding,
        next,
        save: () => {
            naming.save(next);
        },
        step,
    };
    const head = headOf(step, walked, { app, name: naming.name.trim() });
    const back = (): void => {
        go(at - 1);
    };
    return (
        <section
            aria-label={named('Welcome to Spwn', app)}
            aria-modal="true"
            className="gd-sheet"
            role="dialog"
        >
            <div className="gd-body">
                <Dots at={at} go={go} steps={steps} />
                <Who drawn={drawn} step={step} />
                <Question head={head} heading={heading} />
                <Middle {...stepped} />
                <Answered drawn={drawn} step={step} />
                <Foot {...stepped} back={at > 0 ? back : undefined} key={step} />
            </div>
        </section>
    );
}

// invariant: the Guide of the first launch is one sheet over the window, drawn until it is finished and never again:
// invariant: Open Spwn finishes it, and so does Open Permissions, which opens Settings beneath. A key pressed in it is
// invariant: the Guide's alone, and Tab stays inside its sheet.
export function Guide({
    begin,
    guiding,
    start = 0,
}: {
    readonly begin: Begin;
    readonly guiding: Guiding;
    readonly start?: number;
}): null | ReactElement {
    const [open, setOpen] = useState(true);
    const walked = useWalked(guiding);
    const walking = useWalking(begin, start);
    const over = useRef<HTMLDivElement>(null);
    useVeil(open);
    if (!open || walked === undefined) {
        return null;
    }
    const close = (to?: 'settings'): void => {
        guiding.finish();
        setOpen(false);
        if (to !== undefined) {
            globalThis.location.assign(address({ page: to }));
        }
    };
    const keyed = (event: KeyboardEvent): void => {
        event.stopPropagation();
        if (event.key === 'Tab' && over.current !== null) {
            trapped(event.nativeEvent, over.current);
        }
    };
    return (
        <div id="guide" onKeyDown={keyed}>
            <style href="window-guide" precedence="medium">
                {`${sheet}\n${sizes}`}
            </style>
            <div className="gd-over v-a3" data-tauri-drag-region="deep" ref={over}>
                <Sheet close={close} guiding={guiding} walked={walked} walking={walking} />
                <p className="gd-foot">{named(FOOT, guiding.app)}</p>
            </div>
        </div>
    );
}
