import { Section } from '@spwn/components/graphite';
import { useState } from 'react';
import type { ReactElement } from 'react';

import { actOf } from '../../../../../application/fleet/acts.ts';
import { commandOf } from '../../../../../application/fleet/commands.ts';
import type { Call, Plan } from '../../../../../application/fleet/model.ts';
import { usePage } from '../../shell/context.tsx';

export function Selection({
    machine,
    plan,
}: {
    readonly machine: string;
    readonly plan: Plan;
}): null | ReactElement {
    const [kept, keep] = useState<readonly string[]>([]);
    const keys = plan.keys ?? [];
    const only = keys.filter((key) => !kept.includes(key)).join(',');
    const review = useReview(machine, only, () => {
        keep([]);
    });
    if (keys.length === 0) {
        return null;
    }
    return (
        <Section description="Keep skips a group for this apply only." title="Planned changes">
            {keys.map((key) => (
                <label className="row" key={key}>
                    <input
                        checked={kept.includes(key)}
                        onChange={(event) => {
                            keep(
                                event.target.checked
                                    ? [...kept, key]
                                    : kept.filter((name) => name !== key),
                            );
                        }}
                        type="checkbox"
                    />{' '}
                    Keep {key}
                </label>
            ))}
            <div className="row">
                <button
                    className="btn sm"
                    disabled={only === ''}
                    onClick={() => {
                        review(false);
                    }}
                    type="button"
                >
                    Review changes…
                </button>
                <button
                    className="btn sm"
                    disabled={only === ''}
                    onClick={() => {
                        review(true);
                    }}
                    type="button"
                >
                    Include removals…
                </button>
            </div>
        </Section>
    );
}
function useReview(machine: string, only: string, reset: () => void) {
    const { announce, ask, begin, clock, fleet } = usePage();

    const { preview } = fleet;

    return (remove: boolean): void => {
        if (preview === undefined || only === '') {
            return;
        }
        begin(async () => {
            const picked = await preview(machine, only, remove);
            if (picked.steps.length === 0) {
                announce('Nothing to apply');
                return;
            }
            const call: Call = {
                name: 'machinefile.apply',
                inputs: {
                    machines: [machine],
                    only,
                    seen: [picked.digest],
                    ...(remove ? { remove: 'true' } : {}),
                },
            };
            const base = actOf(
                { name: call.name, inputs: { machines: [machine] } },
                { devices: [], operations: [], library: [], now: clock() },
                fleet.built,
            );
            const command = commandOf(call, fleet.built);
            if ('waits' in command) {
                announce('This machine is unavailable');
                return;
            }
            const answer = await ask({
                ...base,
                call,
                command,
                body: 'Spwn runs these steps once.',
                consequences: picked.steps.map((text) => ({ text })),
                ...(remove
                    ? {
                          danger: true,
                          typed: machine,
                          title: `Apply changes and remove undeclared items on ${machine}?`,
                          verb: 'Apply and remove',
                      }
                    : { verb: 'Apply' }),
            });
            if (answer === undefined) {
                return;
            }
            const ran = await fleet.run(call, answer);
            if (ran.kind === 'done') {
                reset();
            }
            announce(ran.said);
        });
    };
}
