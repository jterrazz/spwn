import { Section } from '@spwn/components/graphite';
import { useState } from 'react';
import type { ReactElement } from 'react';

import type { Plan } from '../../../../../application/fleet/model.ts';
import type { View } from '../../../../../application/fleet/viewed.ts';
import { Worded } from '../../parts/worded.tsx';
import { useReview } from './review.tsx';

function description(plan: Plan, kept: readonly string[]): string | undefined {
    if ((plan.keys ?? []).length === 0) {
        return plan.steps.length === 0 ? 'Nothing to change.' : undefined;
    }
    return kept.length === 0
        ? 'Tick what to leave as it is.'
        : 'What is ticked stays as it is this time.';
}

function useKept(machine: string, plan: Plan, view: undefined | View) {
    const [kept, keep] = useState<readonly string[]>([]);
    const [advice, explain] = useState('');
    const keys = plan.keys ?? [];
    const { review, cancel, expired } = useReview(machine, explain, keep, view);
    return {
        advice: expired ? '' : advice,
        kept,
        keys,
        review,
        toggle: (key: string, checked: boolean): void => {
            cancel();
            explain('');
            keep(checked ? [...kept, key] : kept.filter((name) => name !== key));
        },
    };
}

export function Selection({
    machine,
    plan,
    view,
}: {
    readonly machine: string;
    readonly plan: Plan;
    readonly view?: View;
}): ReactElement {
    const { advice, kept, keys, review, toggle } = useKept(machine, plan, view);
    const only = keys.filter((key) => !kept.includes(key)).join(',');
    const idle = keys.length === 0 && plan.steps.length === 0;
    const removal = kept.length === 0 ? undefined : only;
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
                    Keep {key === 'plugins' ? 'programs' : key}
                </label>
            ))}
            {advice === '' ? null : (
                <p role="alert">
                    <Worded said={advice} />
                </p>
            )}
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
                    {idle ? 'Look for what to remove…' : 'Include removals…'}
                </button>
            </div>
        </Section>
    );
}
