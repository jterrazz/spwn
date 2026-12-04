import type { ReactElement, ReactNode } from 'react';

import type { Confirmed, Step } from '../../../application/gateway/engine.ts';
import { planOf, shown } from './planned.ts';
import type { Planning } from './planned.ts';
import type { Calling } from './reached.ts';
import { sentence } from './retyped.ts';
import type { Retyped } from './retyped.ts';
import { confirmedOf, fieldsOf } from './typed.ts';
import type { Typed } from './typed.ts';

// value: what a step says of the files it may change: those it names, or why it cannot name them.
function writing(step: Step): string {
    if (step.unknown !== undefined) {
        return `It cannot say what it writes: ${step.unknown}.`;
    }
    return step.writes.length === 0 ? 'It writes no file.' : `It writes ${step.writes.join(', ')}.`;
}

// value: the steps of a plan as the engine read them, in their order: what each does, as root or not, what it writes.
function Steps({ steps }: { readonly steps: readonly Step[] }): ReactElement {
    if (steps.length === 0) {
        return (
            <p className="planned-none" role="status">
                Nothing to run: the machine holds it already.
            </p>
        );
    }
    return (
        <ol aria-label="The plan" className="planned">
            {steps.map((step) => (
                <li key={step.does}>
                    <span className="planned-does">{step.does}</span>
                    {step.root ? <span className="planned-root">As root</span> : undefined}
                    <span className="planned-writes">{writing(step)}</span>
                </li>
            ))}
        </ol>
    );
}

/**
 * How a sheet asks at its stage: the fields it draws, what is drawn `above` them and said first, whether it waits
 * (`busy`), its button's label, what a press does with what was typed, and the refusal drawn under a field.
 */
export type Staged = {
    readonly above?: ReactNode;
    readonly busy: boolean;
    readonly fields: readonly Typed[];
    readonly first?: string;
    readonly label: string;
    readonly press: (values: Readonly<Record<string, string>>) => void;
    readonly refused?: Retyped | undefined;
};

/** What a sheet is asked from: its call, what its sheet answered before, and its plan when it shows one first. */
export type Asking = {
    readonly action: Calling;
    readonly answer: (confirmed: Confirmed | undefined) => void;
    readonly plan?: ((name: string) => void) | undefined;
    readonly planning?: Planning | undefined;
    readonly retyped?: Retyped | undefined;
};

// value: the refusal of the plan of the name typed, drawn under that name as a sentence.
function refusedOf(first: Typed, planning: Planning | undefined): Retyped | undefined {
    return planning?.planned?.state === 'refused'
        ? {
              field: first.input,
              values: {},
              why: sentence(planning.planned.why, { [first.input]: planning.name }),
          }
        : undefined;
}

// invariant: a sheet whose call shows its plan first asks the name alone, then shows the plan the engine read for that
// invariant: name, every step with whether it runs as root and what it writes, and only then asks the name typed again
// invariant: and offers its call: a yes is never pressed before the plan it gives is drawn. A plan refused is said
// invariant: under the name, as a sentence, and nothing more is asked. The sheet judges nothing: the engine holds the
// invariant: name typed again against the plugin of the plan, and refuses in its own sentence (plan amendments 139
// invariant: (Q2), 143 (b), 146). Every other sheet asks all its fields at once, as its call declares them.
export function staged(asking: Asking): Staged {
    const { action, answer, plan, planning, retyped } = asking;
    const all = fieldsOf(action);
    const made = (values: Readonly<Record<string, string>>): void => {
        answer(confirmedOf(all, values));
    };
    const [first, ...rest] = all;
    if (plan === undefined || planOf(action) === undefined || first === undefined) {
        return { busy: false, fields: all, label: action.label, press: made, refused: retyped };
    }
    if (shown(planning)) {
        return {
            above: <Steps steps={planning.planned.steps} />,
            busy: false,
            fields: rest.map((each) => ({ ...each, hint: planning.name })),
            first: `The plan of ${planning.name}, read from the machine as it stands.`,
            label: action.label,
            press: made,
        };
    }
    return {
        busy: planning !== undefined && planning.planned === undefined,
        fields: [first],
        label: 'Show the plan',
        press: (values) => {
            plan(values[first.input] ?? '');
        },
        refused: refusedOf(first, planning) ?? retyped,
    };
}
