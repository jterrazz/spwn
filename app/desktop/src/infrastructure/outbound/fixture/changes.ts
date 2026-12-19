import type { Ran } from '../../../application/fleet/gateway.ts';
import { driftOf, fileOf } from './checks.ts';
import { EXTENSIONS } from './found.ts';
import type { Running, Step } from './operate.ts';
import { check, list, operate, said, STEPS, text } from './operate.ts';
import { hosts, nameOf } from './state.ts';
import type { Mutable } from './state.ts';

const READ: Step = ['Reading its Machinefile', 700];
const CHECKED: Step = ['Checking every setting', 900];

// value: an apply's steps: the programs it changes one by one, or every setting set again, or Bun for a Machinefile
// value: applied to its followers.
function stepsOf(
    file: string,
    chosen: readonly { readonly kind: string; readonly name: string }[],
): readonly Step[] {
    if (file !== '') {
        return [READ, ['Installing Bun', 1800], CHECKED];
    }
    if (chosen.length === 0) {
        return [READ, ['Setting what differs', 1500], CHECKED];
    }
    return [
        READ,
        ...chosen.map((one): Step => [
            `${one.kind === 'Install' ? 'Installing' : 'Updating'} ${one.name}`,
            1800,
        ]),
        CHECKED,
    ];
}

async function brought(run: Running, id: string, file: string): Promise<Ran> {
    const { at, call, state } = run;
    const only = list(call, 'only');
    const all = driftOf(state, at, id);
    const picked =
        only.length > 0 ? all.filter((one) => only.includes(one.name.toLowerCase())) : all;
    const chosen = file === '' ? picked : [];
    const done = (): void => {
        state.fixedProg[id] = [...(state.fixedProg[id] ?? []), ...chosen.map((one) => one.name)];
    };
    const outcome = await operate(run, {
        done,
        label: 'Applying its Machinefile…',
        past: 'Applied its Machinefile to',
        steps: stepsOf(file, chosen),
        target: id,
    });
    if (chosen.length > 0) {
        await check(
            run,
            id,
            chosen.map((one) => `p:${one.name}`),
            2000,
        );
    }
    return outcome;
}

// value: an apply: a program kept or removed, or a Machinefile applied to the machines named, or to its followers.
export async function applied(run: Running): Promise<Ran> {
    const { call, state } = run;
    const [machine] = list(call, 'machines');
    const [keep, remove, file] = [
        text(call, 'keep'),
        text(call, 'remove'),
        text(call, 'machinefile'),
    ];
    if (machine !== undefined && keep !== '') {
        state.extraDone.add(`${machine}:${keep}`);
        run.changed();
        return said(`${keep} is kept on ${machine}`);
    }
    if (machine !== undefined && remove !== '') {
        const done = (): void => {
            state.extraDone.add(`${machine}:${remove}`);
        };
        return await operate(run, {
            done,
            label: `Removing ${remove}…`,
            past: `Removed ${remove} from`,
            steps: [[`Removing ${remove}`, 1500]],
            target: machine,
        });
    }
    const targets =
        file === ''
            ? list(call, 'machines')
            : Object.keys(state.machines).filter(
                  (id) =>
                      fileOf(state.machines[id]?.mf ?? '').file.replace(/^@spwn\//u, '') === file,
              );
    const outcomes = await Promise.all(targets.map(async (id) => await brought(run, id, file)));
    return said(outcomes.map((one) => one.said).join('; '));
}

// value: a spawn: the machine is added as the demo adds one, starting, and runs once its steps are done.
export async function spawned(run: Running): Promise<Ran> {
    const { call, state } = run;
    const file = fileOf(text(call, 'machinefile'));
    const [name, host] = [text(call, 'name'), text(call, 'on')];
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
    const done = (): void => {
        const made = state.machines[name];
        if (made !== undefined) {
            made.vm = 'running';
        }
    };
    return await operate(run, {
        done,
        label: `Spawning ${name}…`,
        past: 'Spawned',
        spawn: true,
        steps: STEPS.spawn ?? [],
        target: name,
    });
}

const levelName = (state: Mutable, level: string): string =>
    level === 'all' ? 'All machines' : nameOf(state, level);

function keyOf(state: Mutable, level: string): string {
    if (level === 'all') {
        return 'all';
    }
    return hosts(state).includes(level) ? `host:${level}` : level;
}

// value: an extension set or removed at one level; turning keep-awake off lets the device sleep.
export function setting(run: Running, value: string | undefined): Ran {
    const { call, state } = run;
    const [id, level] = [text(call, 'name'), text(call, 'for')];
    if (id === 'awake' && value === 'off') {
        state.awake = undefined;
        run.changed();
        return said(`${nameOf(state, level)} may sleep again`);
    }
    state.extOverrides[id] = { ...state.extOverrides[id], [keyOf(state, level)]: value };
    run.changed();
    const name = EXTENSIONS.find((one) => one.id === id)?.name ?? id;
    return said(
        value === undefined
            ? `${name} removed for ${levelName(state, level)}`
            : `${name} set on ${levelName(state, level)}`,
    );
}

export function ruled(run: Running, on: boolean): Ran {
    run.state.rules[Number(text(run.call, 'rule')) - 1] = on;
    run.changed();
    return said(on ? 'The rule is on' : 'The rule is off');
}
