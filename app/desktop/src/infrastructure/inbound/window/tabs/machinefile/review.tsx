import { useState } from 'react';

import { actOf } from '../../../../../application/fleet/acts.ts';
import { commandOf } from '../../../../../application/fleet/commands.ts';
import type { Call, Plan } from '../../../../../application/fleet/model.ts';
import { plainly } from '../../../../../application/fleet/plainly.ts';
import type { Pending } from '../../../../../application/fleet/read.ts';
import type { View } from '../../../../../application/fleet/viewed.ts';
import { useAttempt } from '../../parts/review.ts';
import { usePage } from '../../shell/context.tsx';
import type { Repair } from './seen.ts';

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
    view?: View,
) {
    const { begin, fleet, announce } = usePage();
    const approve = useApproval(machine, reset, view);
    const [waiting, show] = useState<Pending>();
    const { start, cancel } = useAttempt(show);

    const { preview } = fleet;

    const review = (only: string | undefined, remove: boolean, repair?: Repair): void => {
        if (preview === undefined || only === '') {
            return;
        }
        const attempt = start(() => {
            review(only, remove, repair);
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
            // invariant: a button that names one app never runs a plan that has come to hold another.
            if (repair !== undefined && picked.alone?.plugin !== repair.plugin) {
                explain(`${repair.name} can no longer be repaired alone. Review all the changes.`);
                return;
            }
            await approve(picked, { only, remove, repair });
        });
    };
    return {
        review,
        cancel,
        expired: waiting?.kind === 'unread',
    };
}

// value: past runs time a whole apply, never a part of it nor one that removes.
function timedWhole(
    usual: number | undefined,
    only: string | undefined,
    remove: boolean,
): { readonly usual?: number } {
    return usual === undefined || only !== undefined || remove ? {} : { usual };
}

function useApproval(
    machine: string,
    reset: (keys: readonly string[]) => void,
    view: undefined | View,
) {
    const { announce, ask, clock, fleet } = usePage();
    return async function approve(
        picked: Plan,
        {
            only,
            remove,
            repair,
        }: { only: string | undefined; remove: boolean; repair: Repair | undefined },
    ) {
        const call = reviewedCall(machine, picked.digest, only, remove);
        const { usual, ...base } = actOf(
            { name: call.name, inputs: { machines: [machine] } },
            view ?? { devices: [], library: [], now: clock(), operations: [] },
            fleet.built,
        );
        const timed = timedWhole(usual, only, remove);
        const command = commandOf(call, fleet.built);
        if ('waits' in command) {
            announce('This machine is unavailable');
            return;
        }
        const told = plainly(picked, view?.library ?? []);
        const answer = await ask({
            ...base,
            ...timed,
            call,
            command,
            body: 'Spwn runs these steps once.',
            consequences: told ?? picked.steps.map((text) => ({ text })),
            ...(told === undefined ? {} : { exact: picked.steps }),
            ...(remove
                ? {
                      danger: true,
                      typed: machine,
                      title: `Apply changes and remove undeclared items on ${machine}?`,
                      verb: 'Apply and remove',
                  }
                : repair === undefined
                  ? { verb: 'Apply' }
                  : { title: `Repair ${repair.name}?`, verb: 'Repair' }),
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
