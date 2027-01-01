import { Button } from '@spwn/components/graphite';
import { useEffect, useId, useRef } from 'react';
import type { ReactElement, ReactNode } from 'react';

import type { Foretold, Line, Rewriting } from '../../../../../application/fleet/composed.ts';
import type { Area, Changing, Step } from './changing.ts';

type Named = (file: string) => string;

const row = (line: number, sign: '+' | '−', text: string): ReactElement => (
    <li data-sign={sign} key={`${String(line)}${sign}`}>
        <span className="n">{line}</span>
        <span aria-label={sign === '+' ? 'becomes' : 'was'} role="img">
            {sign}
        </span>
        <code>{text}</code>
    </li>
);

function Lines({ lines }: { readonly lines: readonly Line[] }): ReactElement {
    return (
        <ol aria-label="Lines of the file" className="rewrites">
            {lines.flatMap(({ is, line, was }) => [
                ...(was === undefined ? [] : [row(line, '−', was)]),
                ...(is === undefined ? [] : [row(line, '+', is)]),
            ])}
        </ol>
    );
}

// invariant: whom a change reaches is said whole, none included, and that no machine moves by it.
function Reach({
    named,
    rewriting: { files, machines, notices },
}: {
    readonly named: Named;
    readonly rewriting: Rewriting;
}): ReactElement {
    return (
        <dl className="reach">
            <dt>Files</dt>
            <dd>{files.length === 0 ? 'None' : files.map((one) => named(one)).join(', ')}</dd>
            <dt>Machines</dt>
            <dd>
                {machines.length === 0
                    ? 'None follow it yet.'
                    : `${machines.join(', ')}. Nothing changes there until you review and apply it.`}
            </dd>
            {notices.map(({ names, said }) => (
                <div className="noticed" key={`${said}${names.join(' ')}`}>
                    <dt>Also</dt>
                    <dd>{names.length === 0 ? said : `${said}: ${names.join(', ')}.`}</dd>
                </div>
            ))}
        </dl>
    );
}

const PARTS = { packs: 'packs', plugins: 'plugins', size: 'size' } as const;

function Answered({
    answer,
    named,
}: {
    readonly answer: Foretold;
    readonly named: Named;
}): ReactNode {
    switch (answer.kind) {
        case 'foretold': {
            return (
                <>
                    <Lines lines={answer.rewriting.lines} />
                    <Reach named={named} rewriting={answer.rewriting} />
                </>
            );
        }
        case 'inherited': {
            const part = PARTS[answer.part];
            return (
                <p>
                    {`The ${part} of this file ${part === 'size' ? 'comes' : 'come'} from ${named(answer.from)}. To change ${part === 'size' ? 'it' : 'them'} here only, this file first takes its own copy, and no longer follows ${named(answer.from)} for ${part === 'size' ? 'it' : 'them'}.`}
                </p>
            );
        }
        case 'same': {
            return <p>The file already says so. There is nothing to write.</p>;
        }
        case 'refused': {
            return <p role="alert">{answer.said}</p>;
        }
        default: {
            return null;
        }
    }
}

// value: the ways on when what is changed comes from another file: that file, or a copy of its part in this one.
function Inherited({
    asked,
    close,
    from,
    open,
}: {
    readonly asked: () => void;
    readonly close: () => void;
    readonly from: string;
    readonly open: (file: string) => void;
}): ReactElement {
    return (
        <div className="acts">
            <Button
                press={() => {
                    open(from);
                }}
                weight="quiet"
            >
                Open that file
            </Button>
            <Button press={close} weight="quiet">
                Cancel
            </Button>
            <Button press={asked} weight="primary">
                Copy here and continue
            </Button>
        </div>
    );
}

type Asked = Exclude<Step, { readonly kind: 'choosing' }>;

function Acts({
    area,
    changing,
    open,
    step,
}: {
    readonly area: Area;
    readonly changing: Changing;
    readonly open: (file: string) => void;
    readonly step: Asked;
}): ReactElement {
    const answer = 'answer' in step ? step.answer : undefined;
    if (answer?.kind === 'inherited') {
        return (
            <Inherited
                asked={() => {
                    changing.ask(area, { ...step.change, own: true });
                }}
                close={changing.close}
                from={answer.from}
                open={open}
            />
        );
    }
    const isEnded = answer?.kind === 'same' || answer?.kind === 'refused';
    const isWriting = step.kind === 'writing';
    return (
        <div className="acts">
            <Button press={changing.close} weight={isEnded ? 'secondary' : 'quiet'}>
                {isEnded ? 'Close' : 'Cancel'}
            </Button>
            {answer?.kind === 'foretold' ? (
                <Button disabled={isWriting} press={changing.write} weight="primary">
                    {isWriting ? 'Writing…' : 'Write to the file'}
                </Button>
            ) : null}
        </div>
    );
}

const SAID = {
    late: 'Somebody changed this file. Reading it again…',
    reading: 'Reading what this would do…',
} as const;

// value: what is known of a change: what it does, or what is still being read, and why its writing failed.
function Said({ named, step }: { readonly named: Named; readonly step: Asked }): ReactElement {
    return (
        <>
            {step.kind === 'shown' && step.moved ? (
                <p className="moved" role="status">
                    Somebody changed this file meanwhile, and their text is kept. This is what your
                    change does now.
                </p>
            ) : null}
            {'answer' in step ? (
                <Answered answer={step.answer} named={named} />
            ) : (
                <p role="status">{SAID[step.kind]}</p>
            )}
            {'failed' in step && step.failed !== undefined ? (
                <p role="alert">{step.failed}</p>
            ) : null}
        </>
    );
}

// value: the steps that wait for the engine, which a screen reader hears as busy.
const BUSY: ReadonlySet<Step['kind'] | undefined> = new Set(['late', 'reading', 'writing']);

/** What a change would do, in the part of the page it was asked from: its lines, whom it reaches, and the one button. */
export function Planned({
    area,
    changing,
    children,
    named,
    open,
}: {
    readonly area: Area;
    readonly changing: Changing;
    // value: what the change is chosen from, drawn until one is.
    readonly children: ReactNode;
    readonly named: Named;
    readonly open: (file: string) => void;
}): null | ReactElement {
    const id = useId();
    const panel = useRef<HTMLDivElement>(null);
    const step = changing.area === area ? changing.step : undefined;
    const kind = step?.kind;
    const isShown = kind === 'shown' || kind === 'writing';
    useEffect(() => {
        if (kind === 'reading' || isShown) {
            panel.current?.focus();
        }
    }, [kind, isShown]);
    if (step === undefined) {
        return null;
    }
    return (
        <div
            aria-busy={BUSY.has(kind)}
            aria-labelledby={step.kind === 'choosing' ? undefined : id}
            className="planned"
            onKeyDown={(event) => {
                if (event.key === 'Escape') {
                    event.stopPropagation();
                    changing.close();
                }
            }}
            ref={panel}
            role="group"
            tabIndex={-1}
        >
            {step.kind === 'choosing' ? (
                children
            ) : (
                <>
                    <h3 id={id}>{step.change.title}</h3>
                    <Said named={named} step={step} />
                    <Acts area={area} changing={changing} open={open} step={step} />
                </>
            )}
        </div>
    );
}
