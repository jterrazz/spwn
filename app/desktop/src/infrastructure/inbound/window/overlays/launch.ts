import { pressWord } from '../../../../application/fleet/foreseen.ts';
import { failedOf } from '../../../../application/fleet/gateway.ts';
import type { Guest, Job, Ran } from '../../../../application/fleet/gateway.ts';
import type { Call, Operation } from '../../../../application/fleet/model.ts';
import { finishSetup, imaged } from '../../../../application/fleet/setup.ts';
import { STAGES } from '../../../../application/fleet/stage.ts';
import type { Setup } from '../../../../application/fleet/stage.ts';
import { returned } from '../shell/holding.ts';
import { opened } from './focus.ts';
import type { Creation } from './journey.tsx';
import type { Around } from './layered.tsx';
import type { submitting } from './spawning.ts';
import { refusedSpawn } from './spawning.ts';

function same(left: Operation, right: Operation): boolean {
    return left.id === right.id && left.target === right.target && left.started === right.started;
}

// invariant: while one press still runs, a guest it has not reached offers no second way forward.
function waiting(creation: Creation): Creation {
    const setup: Setup = { label: 'Waiting for its turn', busy: true };
    return { ...creation, done: true, ...(creation.approved ? { setup } : {}) };
}

function track(around: Around, pending: ReturnType<typeof submitting>, of: Partial<Creation>) {
    const { shown } = around;
    let active: Creation | undefined;
    const claims = new Map<number, Creation>();
    let changed = false;
    const accepted = (operation: Operation, index: number): void => {
        const name = pending.batch.remaining[index];
        if (!operation.spawn || !operation.target || name === undefined) {
            return;
        }
        const old = claims.get(index)?.operation;
        if (old && !same(old, operation)) {
            changed = true;
            return;
        }
        if (active === undefined && shown(null, pending.request)) {
            opened(`machine/${encodeURIComponent(operation.target)}/overview`);
            returned(null);
        }
        if (active && active.operation.id !== operation.id) {
            around.record(waiting(active));
        }
        active = { ...of, operation, name };
        claims.set(index, active);
        around.record(active);
    };

    const release = (): void => {
        for (const creation of claims.values()) {
            if (creation !== active) {
                around.record({ ...creation, done: true });
            }
        }
    };

    return { accepted, release, result: () => ({ active, claims, changed }) };
}

async function complete(
    around: Around,
    { job, presses }: Pressed & { readonly job: Job },
    claims: ReadonlyMap<number, Creation>,
    guests: readonly Guest[],
) {
    for (const creation of claims.values()) {
        around.record(waiting(creation));
    }
    for (const [index, creation] of claims) {
        const guest = guests[index];
        const { name, operation } = creation;
        if (!guest || name === undefined || !around.alive()) {
            return;
        }
        const tell = (setup: Setup): void => {
            around.record({ ...creation, done: true, setup });
        };
        tell({ label: 'Starting', busy: true, at: STAGES.start });
        try {
            tell(
                await finishSetup(around.fleet, {
                    job,
                    guest,
                    claim: operation,
                    name,
                    press: presses[index],
                    alive: around.alive,
                    before: around.view,
                    tell,
                }),
            );
        } catch (error) {
            tell({ label: error instanceof Error ? error.message : String(error) });
        }
    }
}

const broken = (error: unknown): Ran => ({
    kind: 'refused',
    said: error instanceof Error ? error.message : String(error),
});

function settle(
    around: Around,
    active: Creation,
    retry: ReturnType<typeof refusedSpawn>,
    failed: boolean,
): void {
    around.record({ ...active, retry, done: true });
    around.announce(retry.refusal);
    const id = encodeURIComponent(active.operation.target);
    if (globalThis.location.hash !== `#/machine/${id}/overview`) {
        around.report(retry.refusal, failed);
    }
}

type Pressed = {
    readonly call: Call;
    readonly job: Job | undefined;
    readonly presses: readonly string[];
};

// invariant: the preview on screen is tied to the computer the press makes, one word for each. A part nobody could
// invariant: read before it ties nothing.
function tied(call: Call, shown: Job | undefined, count: number): Pressed {
    const job = shown && imaged(shown, call.inputs.image);
    const seen = job?.foreseen;
    if (seen === undefined || !seen.coverable) {
        return { call, job, presses: [] };
    }
    const presses = Array.from({ length: count }, pressWord);
    return {
        call: { ...call, inputs: { ...call.inputs, presses, preview: seen.digest } },
        job,
        presses,
    };
}

const moved = 'Spwn or this file changed since you opened it. Check the steps again.';

const read = async ({ fleet }: Around, file: string): Promise<Job | undefined> =>
    await Promise.resolve(fleet.job?.(file)).catch(() => undefined);

// value: the sheet again, with the steps as they are now and nothing pressed.
function again(
    around: Around,
    pending: ReturnType<typeof submitting>,
    file: string,
    job: Job | undefined,
): void {
    const retry = { ...refusedSpawn(pending, moved), reread: { file, job } };
    if (around.shown({ kind: 'spawn', spawn: retry }, pending.request)) {
        around.announce(retry.refusal);
    }
}

// invariant: the press covers the steps on screen. Anything else read at the press goes back to the sheet.
export async function launch(
    around: Around,
    pending: ReturnType<typeof submitting>,
    call: Call,
    job?: Job,
): Promise<void> {
    if (job) {
        const now = await read(around, job.file);
        if (!around.alive()) {
            return;
        }
        if (now?.snapshot !== job.snapshot || now.foreseen?.digest !== job.foreseen?.digest) {
            again(around, pending, job.file, now);
            return;
        }
    }
    await create(around, pending, tied(call, job, pending.count));
}

// value: a creation that made nothing: back on the sheet, with the list read again when the one shown is no longer held.
async function unmade(
    around: Around,
    pending: ReturnType<typeof submitting>,
    ran: Extract<Ran, { kind: 'refused' }>,
    job: Job | undefined,
): Promise<void> {
    if (ran.stale === true && job) {
        again(around, pending, job.file, await read(around, job.file));
        return;
    }
    const retry = refusedSpawn(pending, ran.said, ran.completed, ran.unfollowed);
    if (around.shown({ kind: 'spawn', spawn: retry }, pending.request)) {
        around.announce(retry.refusal);
    }
}

async function create(
    around: Around,
    pending: ReturnType<typeof submitting>,
    pressed: Pressed,
): Promise<void> {
    const { call, job } = pressed;
    const { fleet, shown } = around;
    const submission = track(around, pending, {
        file: pending.machinefile,
        ...(job ? { approved: true } : {}),
    });
    const { accepted } = submission;
    const ran = await fleet.run(call, { kind: 'yes' }, undefined, accepted).catch(broken);
    const { active, claims, changed } = submission.result();
    if (active) {
        if (ran.kind === 'done') {
            if (
                job &&
                !changed &&
                ran.guests?.length === pending.count &&
                claims.size === pending.count
            ) {
                await complete(around, { ...pressed, job }, claims, ran.guests);
            } else {
                submission.release();
                around.record({ ...active, done: true });
            }
        } else {
            submission.release();
            const retry = refusedSpawn(pending, ran.said, ran.completed, ran.unfollowed);
            settle(around, active, retry, failedOf(ran));
        }
        return;
    }
    if (ran.kind === 'refused') {
        await unmade(around, pending, ran, job);
        return;
    }
    if (shown(null, pending.request)) {
        opened('machines');
        returned(null);
    }
}
