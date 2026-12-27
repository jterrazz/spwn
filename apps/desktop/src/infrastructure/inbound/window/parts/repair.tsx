import type { ReactElement } from 'react';

import { repairOf } from '../../../../application/fleet/repair.ts';
import type { Step } from '../../../../application/fleet/repair.ts';
import { CommandLine } from './line.tsx';

import sheet from './repair.css?inline';

// value: the longest repair that stands at the end of a row, beside its need.
const BRIEF = 60;

export const isBrief = (text: string): boolean => text.length <= BRIEF && !text.includes('`');

function Steps({ steps }: { readonly steps: readonly Step[] }): ReactElement {
    return (
        <>
            {steps.map(({ run, said }, at) => (
                <div className="steps" key={at}>
                    {said === undefined ? null : <p>{said}</p>}
                    {run === undefined ? null : <CommandLine line={run} />}
                </div>
            ))}
        </>
    );
}

// invariant: what to do first is whole under its need, each command on a line of its own; the rest is one press away.
export function Fixes({
    behind = false,
    text,
}: {
    // value: whether a button already does what comes first, so all of it stands behind the press.
    readonly behind?: boolean;
    readonly text: string;
}): ReactElement {
    const told = repairOf(text);
    const { first, rest } = behind ? { first: [], rest: [...told.first, ...told.rest] } : told;
    return (
        <div className="fixes">
            <style href="window-repair" precedence="parts">
                {sheet}
            </style>
            <Steps steps={first} />
            {rest.length === 0 ? null : (
                <details>
                    <summary className="disc">If that is not enough</summary>
                    <Steps steps={rest} />
                </details>
            )}
        </div>
    );
}
