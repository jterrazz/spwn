import type { Answer, Ran } from '../../../application/fleet/gateway.ts';
import type { Call, Operation } from '../../../application/fleet/model.ts';
import { dur } from '../../../application/fleet/said.ts';
import type { Timer } from '../engine/watched.ts';
import { checksOf, driftOf, extrasOf, fileOf } from './checks.ts';
import { EXTENSIONS } from './data.ts';
import { hosts, kids, nameOf } from './state.ts';
import type { Instants, Mutable } from './state.ts';

// value: what an act runs with: the call and the owner's answer, the fixture's state and instants, how it tells a
// value: change, and the clock its steps run on.
export type Running = {
    readonly answer: Answer;
    readonly at: Instants;
    readonly call: Call;
    readonly changed: () => void;
    readonly now: () => number;
    readonly state: Mutable;
    readonly timer: Timer;
};

type Step = readonly [name: string, usual: number];

// value: each operation's named steps and their usual durations (demo v9, state.js `STEPS`).
const STEPS: Readonly<Record<string, readonly Step[]>> = {
    rebuild: [['Erasing its disk', 900], ['Copying the system', 900], ['Starting the machine', 1100], ['Applying its Machinefile', 2200]],
    restart: [['Asking it to shut down', 1200], ['Starting the machine', 1100], ['Waiting for it to answer', 2200]],
    spawn: [['The system image', 900], ['Boot', 2000], ['Its agent', 2400], ['Its checks', 2200]],
    start: [['Starting the machine', 1100], ['Waiting for it to answer', 2400], ['Making the connection safe', 900]],
    stop: [['Asking it to shut down', 1500], ['Turning it off', 900]],
};

const text = (call: Call, key: string): string => {
    const value = call.inputs[key];
    return typeof value === 'string' ? value : (value ?? []).join(',');
};

const list = (call: Call, key: string): readonly string[] => {
    const value = call.inputs[key];
    return typeof value === 'string' ? [value] : (value ?? []);
};

type Mutated = Operation & { cancelled: boolean; ended?: number; said?: string; step: number; stepStarted: number };

// invariant: an operation runs its steps one after the other on the fixture's clock, each for its usual duration,
// then runs what it changes and says its live line ("Stopped development-linux in 2.4 s"); a cancelled one stops
// where it is and changes nothing more.
function operate(run: Running, target: string, label: string, past: string, steps: readonly Step[], done?: () => void, spawn = false): Promise<Ran> {
    const { changed, now, state, timer } = run;
    state.sequence += 1;
    const operation: Mutated = {
        cancellable: false,
        cancelled: false,
        id: String(state.sequence),
        label,
        spawn,
        started: now(),
        step: 0,
        stepStarted: now(),
        steps: steps.map(([name, usual]) => ({ name, usual })),
        target,
    };
    state.operations.push(operation);
    changed();
    return new Promise((resolve) => {
        const next = (): void => {
            if (operation.cancelled) {
                resolve({ kind: 'refused', said: `${label} was stopped` });
                return;
            }
            if (operation.step >= steps.length) {
                operation.ended = now();
                done?.();
                operation.said = `${past} ${state.machines[target] === undefined ? target : nameOf(state, target)} in ${dur(operation.ended - operation.started)}`;
                changed();
                resolve({ kind: 'done', said: operation.said });
                return;
            }
            timer.after(steps[operation.step]?.[1] ?? 0, () => {
                operation.step += 1;
                operation.stepStarted = now();
                if (operation.step < steps.length) {
                    changed();
                }
                next();
            });
        };
        next();
    });
}

const said = (line: string): Promise<Ran> => Promise.resolve({ kind: 'done', said: line });

// value: a check reread: its settings are checking for a while, then read again now (main.js `doneCheck`).
function check(run: Running, machine: string, ids: readonly string[] | 'all', ms: number): Promise<Ran> {
    const { changed, now, state, timer } = run;
    state.checking[machine] = { all: ids === 'all', ids: ids === 'all' ? [] : ids };
    changed();
    return new Promise((resolve) => {
        timer.after(ms, () => {
            delete state.checking[machine];
            if (ids === 'all') {
                state.readAt[machine] = now();
            } else {
                for (const id of ids) {
                    state.readAt[`${machine}:${id}`] = now();
                }
            }
            const checks = checksOf(state, run.at, machine);
            changed();
            resolve({ kind: 'done', said: `Checked ${machine}: ${checks.filter((one) => one.state === 'pass').length} of ${checks.length} pass` });
        });
    });
}

function applied(run: Running): Promise<Ran> {
    const { at, call, state } = run;
    const machines = list(call, 'machines');
    const [machine] = machines;
    const keep = text(call, 'keep');
    const remove = text(call, 'remove');
    const file = text(call, 'machinefile');
    if (machine !== undefined && keep !== '') {
        state.extraDone.add(`${machine}:${keep}`);
        run.changed();
        return said(`${keep} is kept on ${machine}`);
    }
    if (machine !== undefined && remove !== '') {
        return operate(run, machine, `Removing ${remove}…`, `Removed ${remove} from`, [[`Removing ${remove}`, 1500]], () => {
            state.extraDone.add(`${machine}:${remove}`);
        });
    }
    const targets =
        file === ''
            ? machines
            : Object.keys(state.machines).filter((id) => fileOf(state.machines[id]?.mf ?? '').file.replace(/^@spwn\//u, '') === file);
    const runs = targets.map((id) => {
        const only = list(call, 'only');
        const all = driftOf(state, at, id);
        const chosen = file === '' ? (only.length > 0 ? all.filter((one) => only.includes(one.name.toLowerCase())) : all) : [];
        const steps: readonly Step[] =
            file !== ''
                ? [['Reading its Machinefile', 700], ['Installing Bun', 1800], ['Checking every setting', 900]]
                : chosen.length > 0
                  ? [['Reading its Machinefile', 700], ...chosen.map((one): Step => [`${one.kind === 'Install' ? 'Installing' : 'Updating'} ${one.name}`, 1800]), ['Checking every setting', 900]]
                  : [['Reading its Machinefile', 700], ['Setting what differs', 1500], ['Checking every setting', 900]];
        return operate(run, id, 'Applying its Machinefile…', 'Applied its Machinefile to', steps, () => {
            state.fixedProg[id] = [...(state.fixedProg[id] ?? []), ...chosen.map((one) => one.name)];
        }).then(async (outcome) => {
            if (chosen.length > 0) {
                await check(run, id, chosen.map((one) => `p:${one.name}`), 2000);
            }
            return outcome;
        });
    });
    return Promise.all(runs).then((outcomes) => ({ kind: 'done', said: outcomes.map((one) => one.said).join('; ') }));
}

function spawned(run: Running): Promise<Ran> {
    const { call, state } = run;
    const file = fileOf(text(call, 'machinefile'));
    const name = text(call, 'name');
    const host = text(call, 'on');
    const count = Object.keys(state.machines).length;
    state.machines[name] = {
        addr: `${name}.spwn`,
        agent: 'ok',
        color: ['--k1', '--k2', '--k3', '--k4'][count % 4] ?? '--k1',
        cpu: 8,
        cpus: 4,
        disk: file.disk,
        host,
        ip: `192.168.64.${50 + count}`,
        kind: 'vm',
        life: file.life ?? 'kept',
        mem: file.mem,
        mf: file.id,
        purpose: file.d,
        sys: file.sys,
        up: '0 min',
        user: 'you',
        vm: 'starting',
    };
    return operate(run, name, `Spawning ${name}…`, 'Spawned', STEPS.spawn ?? [], () => {
        const made = state.machines[name];
        if (made !== undefined) {
            made.vm = 'running';
        }
    }, true);
}

function levelName(state: Mutable, level: string): string {
    return level === 'all' ? 'All machines' : nameOf(state, level);
}

function setting(run: Running, value: string | undefined): Promise<Ran> {
    const { call, state } = run;
    const id = text(call, 'name');
    const level = text(call, 'for');
    if (id === 'awake' && value === 'off') {
        state.awake = undefined;
        run.changed();
        return said(`${nameOf(state, level)} may sleep again`);
    }
    const key = level === 'all' ? 'all' : hosts(state).includes(level) ? `host:${level}` : level;
    state.extOverrides[id] = { ...state.extOverrides[id], [key]: value };
    run.changed();
    const name = EXTENSIONS.find((one) => one.id === id)?.name ?? id;
    return said(value === undefined ? `${name} removed for ${levelName(state, level)}` : `${name} set on ${levelName(state, level)}`);
}

// value: each act of the demo, replayed in memory (demo v9, main.js `A`).
const ACTS: Readonly<Record<string, (run: Running) => Promise<Ran>>> = {
    'accounts.sign-in': (run) =>
        operate(run, text(run.call, 'on'), 'Signing in…', 'Signed in', [['Waiting for the browser', 1800], ['Saving the sign-in in the vault', 700]], () => {
            run.state.signed = true;
        }),
    'checks.run': (run) => {
        const only = text(run.call, 'only');
        return check(run, text(run.call, 'machine'), only === '' ? 'all' : [only], only === '' ? 1500 : 1000);
    },
    'devices.forget': (run) => {
        const device = text(run.call, 'device');
        const name = nameOf(run.state, device);
        if (kids(run.state, device).length > 0) {
            return Promise.resolve({ kind: 'refused', said: `Machines run on ${name}: move or delete them first` });
        }
        delete run.state.machines[device];
        run.changed();
        return said(`Unlinked ${name}`);
    },
    'devices.link': () => said('Paired a new device'),
    'devices.reach': (run) => {
        const device = text(run.call, 'device');
        return operate(run, device, `Reaching ${nameOf(run.state, device)}…`, 'Still no answer from', [['Reaching it over the tailnet', 1500]]);
    },
    'images.update': (run) =>
        operate(run, 'mac-mini', 'Updating the system image…', 'Updated the system image on', [['Downloading', 2600], ['Checking its signature', 1400]], () => {
            run.state.image = true;
        }),
    'machinefile.apply': applied,
    'machinefile.follow': (run) => {
        const machine = text(run.call, 'machine');
        const file = fileOf(text(run.call, 'machinefile'));
        const raw = run.state.machines[machine];
        if (raw !== undefined) {
            raw.mf = file.id;
        }
        run.state.fixedProg[machine] = file.progs.map(([name]) => name);
        return operate(run, machine, 'Applying its new Machinefile…', 'Applied a new Machinefile to', [['Reading its Machinefile', 700], ['Changing its programs', 2400], ['Checking every setting', 900]]);
    },
    'machines.backup': (run) => {
        const id = text(run.call, 'name');
        return operate(run, id, `Backing up ${id}…`, 'Backed up', [['Copying its data', 2600], ['Checking the copy', 1400]]);
    },
    'machines.create': spawned,
    'machines.delete': (run) => {
        const id = text(run.call, 'name');
        for (const one of run.state.operations) {
            const running = one as Mutated;
            if (running.target === id && running.ended === undefined) {
                running.cancelled = true;
                running.ended = run.now();
            }
        }
        return operate(run, id, `Deleting ${id}…`, 'Deleted', [['Turning it off', 900], ['Erasing its disk', 1100]], () => {
            delete run.state.machines[id];
        });
    },
    'machines.keep': (run) => {
        const id = text(run.call, 'name');
        const raw = run.state.machines[id];
        if (raw !== undefined) {
            raw.life = 'kept';
        }
        run.changed();
        return said(`${id} is kept`);
    },
    'machines.rebuild': (run) => {
        const id = text(run.call, 'name');
        return operate(run, id, `Rebuilding ${id}…`, 'Rebuilt', STEPS.rebuild ?? [], () => {
            const raw = run.state.machines[id];
            run.state.fixedProg[id] = fileOf(raw?.mf ?? '').progs.map(([name]) => name);
            for (const extra of extrasOf(run.state, id)) {
                run.state.extraDone.add(`${id}:${extra.name}`);
            }
            if (raw !== undefined) {
                raw.agent = 'ok';
                raw.vm = 'running';
            }
        });
    },
    'machines.restart': (run) => {
        const id = text(run.call, 'name');
        return operate(run, id, `Restarting ${id}…`, 'Restarted', STEPS.restart ?? [], () => {
            const raw = run.state.machines[id];
            if (raw !== undefined) {
                raw.agent = 'ok';
                raw.vm = 'running';
            }
        });
    },
    'machines.start': (run) => {
        const id = text(run.call, 'name');
        return operate(run, id, `Starting ${id}…`, 'Started', STEPS.start ?? [], () => {
            const raw = run.state.machines[id];
            if (raw !== undefined) {
                raw.vm = 'running';
            }
        });
    },
    'machines.stop': async (run) => {
        const outcomes = await Promise.all(
            list(run.call, 'names').map((id) =>
                operate(run, id, `Stopping ${id}…`, 'Stopped', STEPS.stop ?? [], () => {
                    const raw = run.state.machines[id];
                    if (raw !== undefined) {
                        raw.vm = 'stopped';
                    }
                }),
            ),
        );
        return { kind: 'done', said: outcomes.map((one) => one.said).join('; ') };
    },
    'rules.disable': (run) => ruled(run, false),
    'rules.enable': (run) => ruled(run, true),
    'settings.set': (run) => setting(run, text(run.call, 'value')),
    'settings.unset': (run) => setting(run, undefined),
    'storage.free': (run) =>
        operate(run, text(run.call, 'device'), 'Freeing 41 GB…', 'Freed 41 GB on', [['Deleting the system image', 1800], ['Deleting the leftover disk', 1200]], () => {
            run.state.freed = true;
        }),
    'upkeep.set': (run) => {
        run.state.upkeep = text(run.call, 'at');
        run.changed();
        return said(`Nightly upkeep runs at ${run.state.upkeep}`);
    },
};

function ruled(run: Running, on: boolean): Promise<Ran> {
    const index = Number(text(run.call, 'rule')) - 1;
    run.state.rules[index] = on;
    run.changed();
    return said(on ? 'The rule is on' : 'The rule is off');
}

// invariant: an act asked with a typed name runs only when the name matches what it is made on; a call the demo has
// no act for is refused as not built.
export async function ran(run: Running): Promise<Ran> {
    const act = ACTS[run.call.name];
    if (act === undefined) {
        return { kind: 'refused', said: 'not built yet' };
    }
    const target = text(run.call, 'name') || text(run.call, 'device');
    if (run.answer.kind === 'typed' && run.answer.name !== target) {
        return { kind: 'refused', said: `The name typed is not ${target}` };
    }
    return await act(run);
}

// value: the operations as a read tells them: a copy of each, so a value told never changes after it was told.
export function operationsOf(state: Mutable): readonly Operation[] {
    return state.operations.map((one) => ({
        cancellable: one.cancellable,
        id: one.id,
        label: one.label,
        spawn: one.spawn,
        started: one.started,
        step: one.step,
        stepStarted: one.stepStarted,
        steps: one.steps,
        target: one.target,
        ...(one.ended === undefined ? {} : { ended: one.ended }),
        ...(one.said === undefined ? {} : { said: one.said }),
    }));
}
