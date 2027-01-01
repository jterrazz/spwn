import type { Fleet, Guest, Job, Preview, Ran } from './gateway.ts';
import type { Operation } from './model.ts';
import { reviewedPlans } from './reviewed.ts';
import { awaiting, checkedSetup, failedSetup, installingAt, preparing, STAGES } from './stage.ts';
import type { Setup } from './stage.ts';
import { surprises } from './surprise.ts';
import type { View } from './viewed.ts';
import { placed } from './viewed.ts';

// invariant: the one place that says what Spwn cannot list before a creation: the packs, on an engine with no preview.
export const unlisted = (job: Job): readonly string[] =>
    job.foreseen === undefined ? job.packs : [];

// invariant: a job stops for a review once its computer runs when a part of it could not be read before the press.
export const asksAgain = (job: Job): boolean =>
    job.foreseen === undefined
        ? job.previewed === true || unlisted(job).length > 0
        : !job.foreseen.coverable;

// invariant: the one place that says whether a press covers all of a job. The sheet says it and the press obeys it.
export const covers = (job: Job | undefined): boolean => job?.foreseen?.coverable === true;

// invariant: an image the owner typed is not the one previewed, so the preview says nothing of that computer.
export const imaged = (job: Job, image: unknown): Job =>
    image === undefined ? job : { ...job, foreseen: undefined };

// value: all a setup asks of the fleet.
export type Engine = Pick<Fleet, 'built' | 'covered' | 'fresh' | 'preview' | 'run' | 'verify'>;

type Approval = {
    readonly job: Job;
    readonly claim: Operation;
    readonly guest: Guest;
    readonly name: string;
    readonly press?: string | undefined;
    readonly before: View;
    readonly alive: () => boolean;
    readonly tell: (step: Setup) => void;
};

type Compared = { readonly plan?: Preview; readonly pause?: Setup };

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

function confirmed(
    applied: Extract<Ran, { kind: 'done' }>['applied'],
    plan: Preview,
    { guest, job }: Approval,
): boolean {
    return (
        applied?.digest === plan.digest &&
        applied.machine === guest.id &&
        applied.file === job.file &&
        applied.steps.length === plan.steps.length &&
        applied.steps.every((one, index) => one === plan.steps[index])
    );
}

// invariant: with a preview the engine alone holds the real plan to what was shown. Without one, the window lets
// invariant: through only the installs it can name itself.
async function compared(fleet: Engine, { guest, job, press, tell }: Approval): Promise<Compared> {
    const { foreseen } = job;
    const hearing = {
        coming: (doing: string): void => {
            tell({ ...preparing, doing });
        },
    };
    if (foreseen !== undefined && press !== undefined && fleet.covered !== undefined) {
        const answer = await fleet.covered(guest.id, { digest: foreseen.digest, press }, hearing);
        const { covered, differences, plan } = answer;
        const pause = { label: 'Paused · The plan is not the one you saw', review: true } as const;
        const fits = covered && plan.holds?.file === job.file;
        return fits ? { plan } : { plan, pause: { ...pause, differs: differences } };
    }
    const plan = await fleet.preview?.(guest.id, undefined, false, hearing);
    if (plan === undefined) {
        return { pause: review };
    }
    return matches(plan, job, guest.id) ? { plan } : { plan, pause: beyond(plan, job) };
}

function installing(job: Job, count: number): Setup {
    const tools = job.foreseen?.plugins.length ?? count;
    return {
        label: `Installing ${String(tools)} ${tools === 1 ? 'tool' : 'tools'}`,
        busy: true,
        at: STAGES.install,
    };
}

async function install(
    fleet: Engine,
    approval: Approval,
    plan: Preview,
): Promise<Setup | undefined> {
    const { guest, tell, before, alive, job } = approval;
    const { id } = guest;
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
    tell(installing(job, count));
    const applied = await fleet.run(act.call, { kind: 'yes' }, undefined, (operation) => {
        if (operation.target === id && operation.steps.length === count && operation.step < count) {
            tell(installingAt(plan, operation));
        }
    });
    if (applied.kind === 'refused') {
        return failedSetup('machinefile.apply', applied);
    }
    return confirmed(applied.applied, plan, approval) ? undefined : review;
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
        return failedSetup('machines.start', start);
    }
    const running = started(start, guest);
    if (!running || !alive()) {
        return review;
    }
    return asksAgain(job) ? { label: awaiting, review: true, unseen: true } : running;
}

// invariant: the file and the computer are held to the approval before the plan is, and again once it is installed.
async function settled(
    fleet: Engine,
    approval: Approval,
    running: Guest,
    { pause, plan }: Compared,
): Promise<Setup | undefined> {
    const changed = (await objection(fleet, approval, running)) ?? pause;
    if (changed !== undefined || plan === undefined) {
        return changed ?? review;
    }
    const stopped = await install(fleet, approval, plan);
    return (
        stopped ?? (plan.steps.length > 0 ? await objection(fleet, approval, running) : undefined)
    );
}

// invariant: the only path here is a live creation answer paired with its own operation.
// invariant: a stopped chain hands back a status, never an approval or a stored plan.
export async function finishSetup(fleet: Engine, approval: Approval): Promise<Setup> {
    const { job, tell } = approval;
    const { id } = approval.guest;
    if (!fleet.preview) {
        return review;
    }
    const running = await begun(fleet, approval);
    if ('label' in running) {
        return running;
    }
    tell(preparing);
    const old = await unreadAgain(fleet);
    if (old) {
        return old;
    }
    const seen = await compared(fleet, approval);
    const pause = await settled(fleet, approval, running, seen);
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
    const tools = job.foreseen?.plugins ?? seen.plan?.installation?.tools ?? [];
    return checkedSetup(checks, id, {
        installed: tools.map((one) => one.name.replace('@spwn/', '')),
    });
}
