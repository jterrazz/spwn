import { useState } from 'react';

import { actOf } from '../../../../../application/fleet/acts.ts';
import { commandOf } from '../../../../../application/fleet/commands.ts';
import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import type { Call, Plan } from '../../../../../application/fleet/model.ts';
import { plainly } from '../../../../../application/fleet/plainly.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import type { Pending } from '../../../../../application/fleet/read.ts';
import type { View } from '../../../../../application/fleet/viewed.ts';
import { useAttempt } from '../../parts/review.ts';
import { usePage } from '../../shell/context.tsx';
import { useNamed } from '../../shell/named.ts';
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

// invariant: the question opens with the press, and leaves with the reading it was opened for.
function useOpening(machine: string, view: undefined | View) {
    const { clock, fleet, opens } = usePage();
    return (signal: AbortSignal): ReturnType<NonNullable<typeof opens>> | undefined => {
        const opened = opens?.(
            actOf(
                { name: 'machinefile.apply', inputs: { machines: [machine] } },
                view ?? { devices: [], library: [], now: clock(), operations: [] },
                fleet.built,
            ),
        );
        signal.addEventListener('abort', () => {
            opened?.close();
        });
        return opened;
    };
}

export function useReview(
    machine: string,
    explain: (text: string) => void,
    reset: (keys: readonly string[]) => void,
    view?: View,
) {
    const { announce, begin, fleet } = usePage();
    const opening = useOpening(machine, view);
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
        const opened = opening(attempt.signal);
        begin(async () => {
            explain('');
            const picked = await preview(machine, only, remove, attempt).catch((error: unknown) => {
                opened?.close();
                if (attempt.signal.aborted) {
                    return;
                }
                explain(error instanceof Error ? error.message : 'Could not preview the changes.');
            });
            if (opened?.signal.aborted === true || attempt.signal.aborted || !picked) {
                return;
            }
            if (picked.steps.length === 0) {
                opened?.close();
                announce('Nothing to apply');
                return;
            }
            // invariant: a button that names one app never runs a plan that has come to hold another.
            if (repair !== undefined && picked.alone?.plugin !== repair.plugin) {
                opened?.close();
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

type Asked = { only: string | undefined; remove: boolean; repair: Repair | undefined };

// value: which past runs time what is asked: those of the whole, or those of that one app. One that removes, or that takes
// value: several changes the person picked, is like no other.
function partOf({ only, remove, repair }: Asked): string | undefined {
    if (remove) {
        return undefined;
    }
    return only === undefined ? 'whole' : repair?.plugin;
}

function timedBy(fleet: Fleet, whole: Call, part: string | undefined): { usual?: number } {
    const usual = part === undefined ? undefined : servedOf(fleet.usual(whole, part));
    return usual === undefined ? {} : { usual };
}

function useApproval(
    machine: string,
    reset: (keys: readonly string[]) => void,
    view: undefined | View,
) {
    const { announce, ask, clock, fleet } = usePage();
    const named = useNamed();
    return async function approve(picked: Plan, asked: Asked) {
        const { only, remove, repair } = asked;
        const call = reviewedCall(machine, picked.digest, only, remove);
        const whole: Call = { name: call.name, inputs: { machines: [machine] } };
        const { usual: _, ...base } = actOf(
            whole,
            view ?? { devices: [], library: [], now: clock(), operations: [] },
            fleet.built,
        );
        const timed = timedBy(fleet, whole, partOf(asked));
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
                      title: `Apply changes and remove undeclared items on ${named(machine)}?`,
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
