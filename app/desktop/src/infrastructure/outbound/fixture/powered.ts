import type { Ran } from '../../../application/fleet/gateway.ts';
import { extrasOf, fileOf } from './checks.ts';
import type { Running } from './operate.ts';
import { list, operate, said, STEPS, text } from './operate.ts';
import { kids, nameOf } from './state.ts';

// value: what a machine is once an act on it is done: its agent answers again, and it runs or is stopped.
function poweredTo(
    run: Running,
    id: string,
    vm: 'running' | 'stopped',
    answers = false,
): () => void {
    return () => {
        const raw = run.state.machines[id];
        if (raw === undefined) {
            return;
        }
        raw.vm = vm;
        if (answers) {
            raw.agent = 'ok';
        }
    };
}

export async function started(run: Running): Promise<Ran> {
    const id = text(run.call, 'name');
    return await operate(run, {
        done: poweredTo(run, id, 'running'),
        label: `Starting ${id}…`,
        past: 'Started',
        steps: STEPS.start ?? [],
        target: id,
    });
}

export async function restarted(run: Running): Promise<Ran> {
    const id = text(run.call, 'name');
    return await operate(run, {
        done: poweredTo(run, id, 'running', true),
        label: `Restarting ${id}…`,
        past: 'Restarted',
        steps: STEPS.restart ?? [],
        target: id,
    });
}

export async function stopped(run: Running): Promise<Ran> {
    const outcomes = await Promise.all(
        list(run.call, 'names').map(
            async (id) =>
                await operate(run, {
                    done: poweredTo(run, id, 'stopped'),
                    label: `Stopping ${id}…`,
                    past: 'Stopped',
                    steps: STEPS.stop ?? [],
                    target: id,
                }),
        ),
    );
    return said(outcomes.map((one) => one.said).join('; '));
}

export async function rebuilt(run: Running): Promise<Ran> {
    const id = text(run.call, 'machine');
    const running = poweredTo(run, id, 'running', true);
    const done = (): void => {
        run.state.fixedProg[id] = fileOf(run.state.machines[id]?.mf ?? '').progs.map(
            ([name]) => name,
        );
        for (const extra of extrasOf(run.state, id)) {
            run.state.extraDone.add(`${id}:${extra.name}`);
        }
        running();
    };
    return await operate(run, {
        done,
        label: `Rebuilding ${id}…`,
        past: 'Rebuilt',
        steps: STEPS.rebuild ?? [],
        target: id,
    });
}

// value: a delete stops what runs on the machine first, then erases it.
export async function deleted(run: Running): Promise<Ran> {
    const id = text(run.call, 'name');
    for (const one of run.state.operations) {
        if (one.target === id && one.ended === undefined) {
            one.cancelled = true;
            one.ended = run.now();
        }
    }
    const done = (): void => {
        Reflect.deleteProperty(run.state.machines, id);
    };
    return await operate(run, {
        done,
        label: `Deleting ${id}…`,
        past: 'Deleted',
        steps: [
            ['Turning it off', 900],
            ['Erasing its disk', 1100],
        ],
        target: id,
    });
}

// value: an unlink, refused while machines run on the device.
export function forgotten(run: Running): Ran {
    const device = text(run.call, 'device');
    const name = nameOf(run.state, device);
    if (kids(run.state, device).length > 0) {
        return { kind: 'refused', said: `Machines run on ${name}: move or delete them first` };
    }
    Reflect.deleteProperty(run.state.machines, device);
    run.changed();
    return said(`Unlinked ${name}`);
}

export async function followed(run: Running): Promise<Ran> {
    const machine = text(run.call, 'machine');
    const file = fileOf(text(run.call, 'machinefile'));
    const raw = run.state.machines[machine];
    if (raw !== undefined) {
        raw.mf = file.id;
    }
    run.state.fixedProg[machine] = file.progs.map(([name]) => name);
    return await operate(run, {
        label: 'Applying its new Machinefile…',
        past: 'Applied a new Machinefile to',
        steps: [
            ['Reading its Machinefile', 700],
            ['Changing its programs', 2400],
            ['Checking every setting', 900],
        ],
        target: machine,
    });
}
