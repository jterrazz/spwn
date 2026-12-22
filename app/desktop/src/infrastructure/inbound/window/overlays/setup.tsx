import { Section } from '@spwn/components/graphite';
import { useState } from 'react';
import type { ReactNode } from 'react';

import type { Call } from '../../../../application/fleet/model.ts';
import { servedOf } from '../../../../application/fleet/read.ts';
import { reviewed } from '../../../../application/fleet/reviewed.ts';
import type { View } from '../../../../application/fleet/viewed.ts';
import { usePage } from '../shell/context.tsx';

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
