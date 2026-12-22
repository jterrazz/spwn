import type { Fleet, Guest, Job, Preview, Ran, SignIn } from './gateway.ts';
import type { Operation } from './model.ts';
import { reviewedPlans } from './reviewed.ts';
import { surprises } from './surprise.ts';
import type { View } from './viewed.ts';
import { placed } from './viewed.ts';

export type Setup = {
    readonly label: string;
    readonly busy?: true;
    readonly at?: number;
    readonly part?: number;
    readonly ready?: true;
    readonly installed?: readonly string[];
    readonly check?: true;
    readonly review?: true;
    readonly waits?: readonly SignIn[];
    readonly old?: true;
    readonly left?: true;
};

export const awaiting = 'Running · Review the installation plan';

// invariant: the one place that says what Spwn cannot list before a creation. A job that holds any stops for a review.
export const unlisted = (job: Job): readonly string[] => job.packs;

// value: where a setup stands on its one line: created, then started, installed and checked.
export const STAGES = { create: 0, start: 1, install: 2, check: 3 } as const;

// value: all a setup asks of the fleet.
export type Engine = Pick<Fleet, 'built' | 'fresh' | 'preview' | 'run' | 'verify'>;

type Approval = {
    readonly job: Job;
    readonly claim: Operation;
    readonly guest: Guest;
    readonly name: string;
    readonly before: View;
    readonly alive: () => boolean;
    readonly tell: (step: Setup) => void;
};

function matches(plan: Preview, job: Job, id: string): boolean {
    const { installation } = plan;
    return (
        installation?.machine === id &&
        installation.file === job.file &&
        installation.tools.length === plan.steps.length &&
        installation.tools.every((step) =>
            job.tools.some(
                (tool) =>
                    tool.name === step.name &&
                    (tool.version === undefined || tool.version === step.version) &&
                    (tool.via === undefined || tool.via === step.via),
            ),
        )
    );
}

export function checkedSetup(result: Ran, id: string, tools: readonly string[] = []): Setup {
    if (result.kind === 'done' && result.checks?.machine === id && result.checks.ready) {
        return {
            label: 'Ready',
            ready: true,
            installed: [...new Set([...tools, ...result.checks.installed])],
            waits: result.checks.waits ?? [],
        };
    }
    const label =
        result.kind === 'refused' ||
        (result.checks?.machine === id && !result.said.endsWith('In order'))
            ? result.said
            : 'The checks could not be verified.';
    return { label, check: true };
}

const review = {
    label: 'Paused · Spwn could not confirm the file and computer are still the ones you approved',
};

const unread: Setup = {
    label: 'Paused · Spwn could not read the list of computers again',
    old: true,
};

// invariant: an act makes the list of computers old. Nothing is asked of a guest before it is read again.
export async function unreadAgain(fleet: Engine): Promise<Setup | undefined> {
    return (await fleet.fresh?.()) === false ? unread : undefined;
}

// invariant: a plan the press does not cover installs nothing. It is called a surprise only when it holds one.
function beyond(plan: Preview, job: Job): Setup {
    const names = surprises(plan, job);
    if (names !== undefined) {
        return { label: `Paused · The plan goes beyond what you approved: ${names}` };
    }
    return plan.holds?.file === job.file ? { label: awaiting, review: true } : review;
}

function confirmed(applied: Extract<Ran, { kind: 'done' }>['applied'], plan: Preview): boolean {
    return (
        applied?.digest === plan.digest &&
        applied.machine === plan.installation?.machine &&
        applied.file === plan.installation.file &&
        applied.steps.length === plan.steps.length &&
        applied.steps.every((one, index) => one === plan.steps[index])
    );
}

async function install(
    fleet: Engine,
    approval: Approval,
    plan: Preview,
): Promise<Setup | undefined> {
    const { guest, tell, before, alive, job } = approval;
    const { id } = guest;
    if (!matches(plan, job, id)) {
        return beyond(plan, job);
    }
    if (!plan.steps.length) {
        return;
    }
    // invariant: a list may get old after the last look. It is waited for, never taken for a change.
    const old = await unreadAgain(fleet);
    if (old) {
        return old;
    }
    const act = reviewedPlans(new Map([[id, plan]]), before, fleet);
    if (!alive() || !act || 'waits' in act.command) {
        return review;
    }
    const count = plan.steps.length;
    tell({
        label: `Installing ${String(count)} ${count === 1 ? 'tool' : 'tools'}`,
        busy: true,
        at: STAGES.install,
    });
    const applied = await fleet.run(act.call, { kind: 'yes' }, undefined, (operation) => {
        if (operation.target === id && operation.steps.length === count && operation.step < count) {
            tell({
                label: `Installing ${String(operation.step + 1)} of ${String(count)}`,
                busy: true,
                at: STAGES.install,
                part: operation.step / count,
            });
        }
    });
    if (applied.kind === 'refused') {
        return { label: applied.said };
    }
    return confirmed(applied.applied, plan) ? undefined : review;
}

async function valid(fleet: Engine, approval: Approval, target: Guest): Promise<boolean> {
    const { alive, job, claim } = approval;
    return alive() && (await fleet.verify?.(job, target, claim)) === true && alive();
}

async function objection(
    fleet: Engine,
    approval: Approval,
    target: Guest,
): Promise<Setup | undefined> {
    return (
        (await unreadAgain(fleet)) ?? ((await valid(fleet, approval, target)) ? undefined : review)
    );
}

function started(start: Extract<Ran, { kind: 'done' }>, guest: Guest): Guest | undefined {
    const running = start.guests?.[0];
    return running?.id === guest.id && running.name === guest.name && running.state === 'running'
        ? running
        : undefined;
}

function fresh({ before, guest, name }: Approval): boolean {
    return !placed(before, guest.id).device && guest.name === name && guest.state === 'stopped';
}

async function begun(fleet: Engine, approval: Approval): Promise<Guest | Setup> {
    const { guest, tell, alive, job } = approval;
    tell({ label: 'Starting', busy: true, at: STAGES.start });
    const why = fresh(approval) ? await objection(fleet, approval, guest) : review;
    if (why) {
        return why;
    }
    const start = await fleet.run(
        { name: 'machines.start', inputs: { name: guest.id } },
        { kind: 'yes' },
        undefined,
        () => undefined,
    );
    if (start.kind === 'refused') {
        return { label: start.said };
    }
    const running = started(start, guest);
    if (!running || !alive()) {
        return review;
    }
    return unlisted(job).length > 0 ? { label: awaiting, review: true } : running;
}

// invariant: the only path here is a live creation answer paired with its own operation.
// invariant: a stopped chain hands back a status, never an approval or a stored plan.
export async function finishSetup(fleet: Engine, approval: Approval): Promise<Setup> {
    const { tell } = approval;
    const { id } = approval.guest;
    if (!fleet.preview) {
        return review;
    }
    const running = await begun(fleet, approval);
    if ('label' in running) {
        return running;
    }
    tell({ label: 'Preparing the installation', busy: true, at: STAGES.install });
    const old = await unreadAgain(fleet);
    if (old) {
        return old;
    }
    const plan = await fleet.preview(id, undefined, false);
    const pause =
        (await objection(fleet, approval, running)) ??
        (await install(fleet, approval, plan)) ??
        (plan.steps.length > 0 ? await objection(fleet, approval, running) : undefined);
    if (pause) {
        return pause;
    }
    tell({ label: 'Checking', busy: true, at: STAGES.check });
    const checks = await fleet.run(
        { name: 'checks.run', inputs: { machine: id } },
        { kind: 'yes' },
        undefined,
        () => undefined,
    );
    return checkedSetup(
        checks,
        id,
        plan.installation?.tools.map((tool) => tool.name.slice(6)),
    );
}
