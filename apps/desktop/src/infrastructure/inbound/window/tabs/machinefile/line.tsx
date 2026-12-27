import { Ring } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

import type { Call } from '../../../../../application/fleet/model.ts';
import { Worded } from '../../parts/worded.tsx';
import type { Pressed } from './pressed.ts';
import type { Line, Seen } from './seen.ts';
import { Act } from './verbs.tsx';

// value: what keeps the ring from being full and stands in no row of its own.
const besideOf = ({ others, unread }: Extract<Line, { kind: 'ring' }>): readonly string[] => [
    ...(unread === 0 ? [] : [`${String(unread)} not read`]),
    ...(others === 0
        ? []
        : [others === 1 ? '1 setting differs' : `${String(others)} settings differ`]),
];

function RingFacts({
    line,
    stamped,
}: {
    readonly line: Extract<Line, { kind: 'ring' }>;
    readonly stamped: null | ReactElement;
}): ReactElement {
    return (
        <div className="tt">
            <Ring failing={line.failing} pass={line.pass} total={line.total} />
            {line.iso === '' ? (
                <span className="t3">Not checked yet</span>
            ) : (
                <>
                    <span title={line.counted}>
                        <span className="mono">{`${String(line.pass)}/${String(line.total)}`}</span>{' '}
                        met
                    </span>
                    {besideOf(line).map((said) => (
                        <span className="t2" key={said}>
                            {said}
                        </span>
                    ))}
                    <span className="t3">
                        <time dateTime={line.iso} title={line.title}>
                            {line.at === 'now' ? 'just now' : line.at}
                        </time>
                    </span>
                </>
            )}
            {stamped}
        </div>
    );
}

// value: how old the answer drawn is, or that it is being read again.
function agedBy({ kept, reread }: Pick<Seen, 'kept' | 'reread'>): null | ReactElement {
    if (reread !== undefined) {
        return (
            <span className="t3" role="status">
                {reread}
            </span>
        );
    }
    return kept === undefined ? null : <span className="mono t3">{kept}</span>;
}

function LineFacts({ seen }: { readonly seen: Seen }): ReactElement {
    const { line } = seen;
    const stamped = agedBy(seen);
    switch (line.kind) {
        case 'ring': {
            return <RingFacts line={line} stamped={stamped} />;
        }
        case 'checking': {
            return (
                <div className="tt">
                    <i className="dot" data-tone="busy" />
                    <span className="t2">Checking…</span>
                </div>
            );
        }
        case 'refused': {
            return (
                <div className="tt" role="alert">
                    <i className="dot" data-tone="warn" />
                    <span>
                        <Worded said={line.said} />
                    </span>
                    {stamped}
                </div>
            );
        }
        case 'off': {
            return (
                <div className="tt">
                    <i className="dot" data-tone="off" />
                    <span className="mono">—</span>
                    <span className="t3">
                        <Worded said={line.said} />
                    </span>
                    {stamped}
                </div>
            );
        }
        default: {
            return (
                <div className="tt">
                    <i className="dot" data-tone="off" />
                    <span className="mono">—</span>
                    {line.said === undefined ? null : (
                        <span className="t3">
                            <Worded said={line.said} />
                        </span>
                    )}
                    {stamped}
                </div>
            );
        }
    }
}

// value: the ring line: what the checks found, then Check now and, on a machine, Change…, which opens the Machinefile
// value: change sheet: machinefile.follow is never asked before a Machinefile is picked there.
export function RingLine({
    pressed,
    seen,
}: {
    readonly pressed: Pressed;
    readonly seen: Seen;
}): ReactElement {
    const check: Call = { inputs: { machine: seen.machine }, name: 'checks.run' };
    return (
        <div className="mfline">
            <LineFacts seen={seen} />
            <div className="acts">
                {seen.checkNow.off ? (
                    <button className="btn sm" disabled type="button">
                        {seen.checkNow.label}
                    </button>
                ) : (
                    <Act call={check} className="btn sm" pressed={pressed}>
                        {seen.checkNow.label}
                    </Act>
                )}
                {seen.change ? (
                    <button
                        className="btn sm"
                        onClick={(event) => {
                            pressed.change(event.currentTarget);
                        }}
                        type="button"
                    >
                        Change…
                    </button>
                ) : null}
            </div>
        </div>
    );
}
