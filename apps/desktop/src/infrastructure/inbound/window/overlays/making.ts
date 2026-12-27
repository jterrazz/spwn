import { useState } from 'react';

import type { Setup } from '../../../../application/fleet/stage.ts';
import type { Making } from '../shell/view.ts';
import type { Creation } from './journey.tsx';
import { nameOf } from './underway.tsx';

const stopped = ({ busy, left, ready }: Setup): boolean =>
    busy !== true && left !== true && ready !== true;

const NONE: Making = { creating: {}, waiting: [] };

// value: what the frame says of the computers of this window: the name of each one still being made, by the address its
// value: page already has, and those whose setup stopped until their owner looks at it.
function makingIn(jobs: readonly Creation[]): Making {
    const named = jobs.filter(
        ({ name, operation }) => name !== undefined || operation.ended === undefined,
    );
    return {
        creating: Object.fromEntries(named.map((job) => [job.operation.target, nameOf(job, true)])),
        waiting: jobs
            .filter(({ setup }) => setup !== undefined && stopped(setup))
            .map(({ operation }) => operation.target),
    };
}

// invariant: one object for as long as it says the same: a new one at each draw would redraw the page under every sheet.
export function useMaking(jobs: readonly Creation[]): Making {
    const [held, hold] = useState(NONE);
    const making = makingIn(jobs);
    if (JSON.stringify(making) === JSON.stringify(held)) {
        return held;
    }
    hold(making);
    return making;
}
