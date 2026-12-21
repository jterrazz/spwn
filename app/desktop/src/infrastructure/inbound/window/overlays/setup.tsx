import { Section } from '@spwn/components/graphite';
import { useState } from 'react';
import type { ReactElement, ReactNode } from 'react';

import type { Call, Machine } from '../../../../application/fleet/model.ts';
import { servedOf } from '../../../../application/fleet/read.ts';
import { reviewed } from '../../../../application/fleet/reviewed.ts';
import type { View } from '../../../../application/fleet/viewed.ts';
import { usePage } from '../shell/context.tsx';
import type { Journey } from './journey.tsx';
import { runningOn } from './read.ts';

export function useStep(view: View) {
    const { announce, ask, begin, fleet } = usePage();
    const [message, tell] = useState('');
    const [busy, working] = useState(false);
    const run = (call: Call): void => {
        working(true);
        tell(call.name === 'machinefile.apply' ? 'Reading the current plan…' : '');
        begin(async () => {
            try {
                const act = await reviewed(call, view, fleet);
                if (!act) {
                    tell('Reviewed. Nothing to apply. Run checks next.');
                    return;
                }
                tell('');
                const answer = await ask(act);
                if (!answer) {
                    return;
                }
                tell('Waiting for the engine…');
                const result = await fleet.run(act.call, answer);
                announce(result.said);
                tell(result.said);
            } catch (error) {
                tell(error instanceof Error ? error.message : String(error));
            } finally {
                working(false);
            }
        });
    };
    return { busy, message, run };
}

export function Setup({
    machine,
    journey,
}: {
    readonly machine: Machine;
    readonly journey: Journey;
}): ReactElement {
    const { view } = journey;
    const { busy, message, run } = useStep(view);
    const { id, power } = machine;
    const running = runningOn(view, id);
    return (
        <Section title={`Created · ${machine.name} · ${power}`}>
            {running || busy ? (
                <p role="status">{running?.label ?? 'Waiting for your answer or the engine…'}</p>
            ) : (
                <Next journey={journey} machine={machine} run={run} />
            )}
            {message ? <p role="status">{message}</p> : null}
        </Section>
    );
}

type NextProps = {
    readonly machine: Machine;
    readonly journey: Journey;
    readonly run: ReturnType<typeof useStep>['run'];
};

function Next({ machine, journey, run }: NextProps): ReactElement {
    const { id, power } = machine;
    const { view, shown } = journey;
    const file = view.machinefiles?.[id];
    if (power === 'stopped') {
        return <Start id={id} run={run} />;
    }
    if (power !== 'running') {
        return <p>Waiting for the machine to start or stop.</p>;
    }
    if (file?.follows === false) {
        return (
            <div className="row">
                <span>No Machinefile selected.</span>
                <button
                    className="btn"
                    onClick={() => {
                        shown({ kind: 'machinefile', changing: { machine: id } });
                    }}
                    type="button"
                >
                    Choose Machinefile
                </button>
            </div>
        );
    }
    return (
        <div className="row">
            <span>
                {file?.refused ??
                    (file?.plan?.steps.length === 0
                        ? 'No changes in the last plan.'
                        : 'Review the plan before applying changes. Checks run separately.')}
            </span>
            <button
                className="btn"
                onClick={() => {
                    run({ name: 'machinefile.apply', inputs: { machines: [id] } });
                }}
                type="button"
            >
                Review plan
            </button>
            <button
                className="btn"
                onClick={() => {
                    run({ name: 'checks.run', inputs: { machine: id } });
                }}
                type="button"
            >
                Run checks
            </button>
        </div>
    );
}

export function Disks({ view }: { readonly view: View }): ReactNode {
    const { busy, message, run } = useStep(view);
    const disks = servedOf(view.leftovers);
    if (disks === undefined || disks.length === 0) {
        return null;
    }
    return (
        <Section title="Leftover disks">
            <p>
                Stopped temporary machines on this Mac. Removing a disk also deletes its machine.
                Capacity can exceed space freed.
            </p>
            {disks.map(({ machine, review, size }) => {
                const capacity = servedOf(size);
                return (
                    <div className="row" key={machine}>
                        <span>
                            {machine} ·{' '}
                            {capacity === undefined
                                ? 'Size unknown'
                                : `${String(capacity)} GiB capacity`}{' '}
                            · {review ? `From ${review.origin}` : 'Origin unverified'}
                        </span>
                        {review && !busy ? (
                            <button
                                className="btn"
                                onClick={() => {
                                    run({
                                        name: 'machines.delete',
                                        inputs: { name: machine },
                                        reviewedDisk: review,
                                    });
                                }}
                                type="button"
                            >
                                Review removal
                            </button>
                        ) : null}
                    </div>
                );
            })}
            {message ? <p role="status">{message}</p> : null}
        </Section>
    );
}

function Start({
    id,
    run,
}: {
    readonly id: string;
    readonly run: ReturnType<typeof useStep>['run'];
}): ReactElement {
    return (
        <div className="row">
            <span>Start the machine to review changes, apply them and run checks.</span>
            <button
                className="btn"
                onClick={() => {
                    run({ name: 'machines.start', inputs: { name: id } });
                }}
                type="button"
            >
                Start machine
            </button>
        </div>
    );
}
