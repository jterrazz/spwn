import type { Aimed } from '../../../../application/fleet/gateway.ts';
import { once } from '../deadline.ts';
import { unreadOf } from '../unread.ts';
import type { Link } from '../watched.ts';
import { everyOf, listOf } from './asked.ts';

// value: the step of a link's plan that says the host it goes to (packages/core/engine/device, `linkPlan`).
const STEP = /^connect to (?<host>\S+) over SSH and ask /u;

export function hostOf(plan: unknown): string | undefined {
    const steps = everyOf(listOf(plan, 'steps'), (step) =>
        typeof step === 'string' ? step : undefined,
    );
    return steps?.map((step) => STEP.exec(step)?.groups?.host).find((host) => host !== undefined);
}

// invariant: a link is asked for its plan, so the engine reaches and keeps nothing.
export async function aimedAt(link: Link, name: string): Promise<Aimed> {
    const told = await once(link, {
        call: 'devices.link',
        input: { name },
        word: { planned: true },
    });
    const host = told.kind === 'answer' ? hostOf(told.answer) : undefined;
    return host === undefined ? { said: unreadOf(told, 'a link') } : { host };
}
