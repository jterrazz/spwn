import { useState } from 'react';

import { actOf } from '../../../../../application/fleet/acts.ts';
import { commandOf } from '../../../../../application/fleet/commands.ts';
import type { Call, Plan } from '../../../../../application/fleet/model.ts';
import type { Pending } from '../../../../../application/fleet/read.ts';
import { useAttempt } from '../../parts/review.ts';
import { usePage } from '../../shell/context.tsx';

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

export function useReview(
    machine: string,
    explain: (text: string) => void,
    reset: (keys: readonly string[]) => void,
) {
    const { begin, fleet, announce } = usePage();
    const approve = useApproval(machine, reset);
    const [waiting, show] = useState<Pending>();
    const { start, cancel } = useAttempt(show);

    const { preview } = fleet;

    const review = (only: string | undefined, remove: boolean): void => {
        if (preview === undefined || only === '') {
            return;
        }
        const attempt = start(() => {
            review(only, remove);
        });
        begin(async () => {
            explain('');
            const picked = await preview(machine, only, remove, attempt).catch((error: unknown) => {
                if (attempt.signal.aborted) {
                    return;
                }
                explain(error instanceof Error ? error.message : 'Could not preview the changes.');
            });
            if (attempt.signal.aborted || picked === undefined) {
                return;
            }
            if (picked.steps.length === 0) {
                announce('Nothing to apply');
                return;
            }
            await approve(picked, only, remove);
        });
    };
    return {
        review,
        cancel,
        expired: waiting?.kind === 'unread',
    };
}

function useApproval(machine: string, reset: (keys: readonly string[]) => void) {
    const { announce, ask, clock, fleet } = usePage();
    return async function approve(picked: Plan, only: string | undefined, remove: boolean) {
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
            reset([]);
        }
        announce(ran.said);
    };
}
