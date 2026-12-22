import { Section } from '@spwn/components/graphite';
import { useState } from 'react';
import type { ReactElement } from 'react';

import type { Plan } from '../../../../../application/fleet/model.ts';
import { useReview } from './review.tsx';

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
    const { review, cancel, expired } = useReview(machine, explain, keep);
    function toggle(key: string, checked: boolean) {
        cancel();
        explain('');
        keep(checked ? [...kept, key] : kept.filter((name) => name !== key));
    }
    return (
        <Section description={description(kept)} title="Planned changes">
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
