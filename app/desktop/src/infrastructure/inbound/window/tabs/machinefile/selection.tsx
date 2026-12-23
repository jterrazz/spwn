import { Section } from '@spwn/components/graphite';
import { useState } from 'react';
import type { ReactElement } from 'react';

import type { Plan } from '../../../../../application/fleet/model.ts';
import { useReview } from './review.tsx';

function description(plan: Plan, kept: readonly string[]): string | undefined {
    if ((plan.keys ?? []).length === 0) {
        return plan.steps.length === 0 ? 'Nothing to change.' : undefined;
    }
    return kept.length === 0
        ? 'Tick what to leave as it is.'
        : 'What is ticked stays as it is this time.';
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
    const { review, cancel, expired } = useReview(machine, explain, keep);
    function toggle(key: string, checked: boolean) {
        cancel();
        explain('');
        keep(checked ? [...kept, key] : kept.filter((name) => name !== key));
    }
    return (
        <Section description={description(plan, kept)} title="Planned changes">
            {keys.map((key) => (
                <label className="row" key={key}>
                    <input
                        checked={kept.includes(key)}
                        onChange={(event) => {
                            toggle(key, event.target.checked);
                        }}
                        type="checkbox"
                    />{' '}
                    Keep {key}
                </label>
            ))}
            {expired || advice === '' ? null : <p role="alert">{advice}</p>}
            <div className="row">
                {keys.length === 0 ? null : (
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
                )}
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
