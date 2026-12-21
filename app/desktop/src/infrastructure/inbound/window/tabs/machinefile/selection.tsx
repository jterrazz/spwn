import { Section } from '@spwn/components/graphite';
import { useState } from 'react';
import type { ReactElement } from 'react';

import { actOf } from '../../../../../application/fleet/acts.ts';
import { commandOf } from '../../../../../application/fleet/commands.ts';
import type { Call, Plan } from '../../../../../application/fleet/model.ts';
import { usePage } from '../../shell/context.tsx';

function description(kept: readonly string[]): string {
    return kept.length === 0
        ? 'Keep skips a group once. Include removals reviews the whole file, including groups with no other changes.'
        : 'Only the selected groups and their removals will be reviewed.';
}

export function Selection({
    machine,
    plan,
}: {
    readonly machine: string;
    readonly plan: Plan;
}): ReactElement {
    const [kept, keep] = useState<readonly string[]>([]);
    const [advice, explain] = useState('');
    const keys = plan.keys ?? [];
    const only = keys.filter((key) => !kept.includes(key)).join(',');
    const removal = kept.length === 0 ? undefined : only;
    const review = useReview(machine, explain, () => {
        keep([]);
    });
    return (
        <Section description={description(kept)} title="Planned changes">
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
            {advice === '' ? null : <p role="alert">{advice}</p>}
            <div className="row">
                <button
                    className="btn sm"
                    disabled={only === ''}
                    onClick={() => {
                        review(only, false);
                    }}
                    type="button"
                >
                    Review changes…
                </button>
                <button
                    className="btn sm"
                    disabled={removal === ''}
                    onClick={() => {
                        review(removal, true);
                    }}
                    type="button"
                >
                    Include removals…
                </button>
            </div>
        </Section>
    );
}

function reviewedCall(
    machine: string,
    digest: string,
    only: string | undefined,
    remove: boolean,
): Call {
    return {
        name: 'machinefile.apply',
        inputs: {
            machines: [machine],
            ...(only === undefined ? {} : { only }),
            seen: [digest],
            ...(remove ? { remove: 'true' } : {}),
        },
    };
}

function useReview(machine: string, explain: (text: string) => void, reset: () => void) {
    const { announce, ask, begin, clock, fleet } = usePage();

    const { preview } = fleet;

    return (only: string | undefined, remove: boolean): void => {
        if (preview === undefined || only === '') {
            return;
        }
        begin(async () => {
            explain('');
            const picked = await preview(machine, only, remove).catch((error: unknown) => {
                explain(error instanceof Error ? error.message : 'Could not preview the changes.');
            });
            if (picked === undefined) {
                return;
            }
            if (picked.steps.length === 0) {
                announce('Nothing to apply');
                return;
            }
            const call = reviewedCall(machine, picked.digest, only, remove);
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
