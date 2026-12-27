import { unavailable } from '../../../application/fleet/commands.ts';
import type { Ran } from '../../../application/fleet/gateway.ts';
import type { Operation } from '../../../application/fleet/model.ts';
import { hm, serviceName } from '../../../application/fleet/said.ts';
import { applied, ruled, spawned, turned } from './changes.ts';
import type { Running } from './operate.ts';
import { check, operate, said, text } from './operate.ts';
import { deleted, followed, forgotten, restarted, started, stopped } from './powered.ts';
import { everyOne, nameOf } from './state.ts';
import type { Mutable } from './state.ts';

function signedIn(run: Running): () => void {
    return () => {
        run.state.signed = true;
    };
}

function marked(run: Running, key: 'freed' | 'image'): () => void {
    return () => {
        run.state[key] = true;
    };
}

async function checked(run: Running): Promise<Ran> {
    const only = text(run.call, 'only');
    return await check(
        run,
        text(run.call, 'machine'),
        only === '' ? 'all' : [only],
        only === '' ? 1500 : 1000,
    );
}

function kept(run: Running): Ran {
    const id = text(run.call, 'machine');
    const raw = run.state.machines[id];
    if (raw !== undefined) {
        raw.life = 'kept';
    }
    run.changed();
    return said(`${id} is kept`);
}

function renamed(run: Running): Ran {
    const [id, name] = [text(run.call, 'machine'), text(run.call, 'name')];
    const isHeld = everyOne(run.state)
        .filter((one) => one !== id)
        .some((one) => [one, nameOf(run.state, one).toLowerCase()].includes(name.toLowerCase()));
    const raw = run.state.machines[id];
    if (raw === undefined || isHeld) {
        return { kind: 'refused', said: `${name} is taken. Choose a different name.` };
    }
    raw.name = name;
    run.changed();
    return said(`Renamed to ${name}`);
}

function upkept(run: Running): Ran {
    run.state.upkeep = text(run.call, 'at');
    run.changed();
    return said(`Nightly upkeep runs at ${run.state.upkeep}`);
}

function awaken(run: Running): Ran {
    const term = text(run.call, 'for');
    run.state.awake = term.startsWith('until ')
        ? term.slice('until '.length)
        : hm(run.now() + Number.parseInt(term, 10) * 3_600_000);
    run.changed();
    return said(`${nameOf(run.state, text(run.call, 'device'))} stays awake`);
}

function slept(run: Running): Ran {
    run.state.awake = undefined;
    run.changed();
    return said(`${nameOf(run.state, text(run.call, 'device'))} may sleep again`);
}

function served(run: Running): Ran {
    run.state.servers.add(text(run.call, 'machine'));
    run.changed();
    return said(`${text(run.call, 'machine')} is a server`);
}

function unserved(run: Running): Ran {
    run.state.servers.delete(text(run.call, 'machine'));
    run.changed();
    return said(`${text(run.call, 'machine')} is no longer kept running`);
}

function cancelled(run: Running): Ran {
    const operation = run.state.operations.find(({ id }) => id === text(run.call, 'id'));
    if (operation === undefined || operation.ended !== undefined) {
        return { kind: 'refused', said: 'Nothing is running under that name.' };
    }
    operation.cancelled = true;
    operation.ended = run.now();
    run.changed();
    return said(`Cancelled ${operation.label}`);
}

// value: each act of the demo, replayed in memory.
const ACTS: Readonly<Record<string, (run: Running) => Promise<Ran> | Ran>> = {
    'accounts.sign-in': async (run) =>
        await operate(run, {
            cancellable: true,
            done: signedIn(run),
            label: 'Signing in…',
            past: 'Signed in',
            says: `${text(run.call, 'on')} is signed in to ${serviceName(text(run.call, 'account'), run.call.windowService)}`,
            shown: { address: 'https://github.com/login/device', code: 'WDJB-MJHT' },
            steps: [
                ['Waiting for the browser', 1800],
                ['Saving the sign-in in the vault', 700],
            ],
            target: text(run.call, 'on'),
        }),
    'awake.keep': awaken,
    'awake.off': slept,
    'checks.run': checked,
    'devices.forget': forgotten,
    'devices.link': () => said('Linked a new device'),
    'devices.reach': async (run) =>
        await new Promise((resolve) => {
            run.timer.after(1500, () => {
                resolve({
                    kind: 'refused',
                    said: 'Open Spwn on the other Mac and check SSH access.',
                    unanswered: true,
                });
            });
        }),
    'extensions.off': (run) => turned(run, 'off'),
    'extensions.on': (run) => turned(run, 'on'),
    'extensions.unset': (run) => turned(run, undefined),
    'images.update': async (run) =>
        await operate(run, {
            done: marked(run, 'image'),
            label: 'Updating the system image…',
            past: 'Updated the system image on',
            steps: [
                ['Downloading', 2600],
                ['Checking its signature', 1400],
            ],
            target: 'mac-mini',
        }),
    'machinefile.apply': applied,
    'machinefile.follow': followed,
    'machines.create': spawned,
    'machines.delete': deleted,
    'machines.edit': renamed,
    'machines.keep': kept,
    'machines.restart': restarted,
    'machines.start': started,
    'machines.stop': stopped,
    'operations.cancel': cancelled,
    'rules.disable': (run) => ruled(run, false),
    'rules.enable': (run) => ruled(run, true),
    'servers.disable': unserved,
    'servers.enable': served,
    'storage.free': async (run) =>
        await operate(run, {
            done: marked(run, 'freed'),
            label: 'Freeing 41 GB…',
            past: 'Freed 41 GB on',
            steps: [
                ['Deleting the system image', 1800],
                ['Deleting the leftover disk', 1200],
            ],
            target: text(run.call, 'device'),
        }),
    'upkeep.set': upkept,
};

// invariant: an act asked with a typed name runs only when the name is the one its place is shown by; a call the demo has
// no act for is refused as not built.
export async function ran(run: Running): Promise<Ran> {
    if (run.call.name === 'machines.rebuild') {
        return { kind: 'refused', said: unavailable };
    }
    const act = ACTS[run.call.name];
    if (act === undefined) {
        return { kind: 'refused', said: 'Not available yet.' };
    }
    const machine = text(run.call, 'machine');
    const target =
        text(run.call, 'name') ||
        text(run.call, 'device') ||
        (machine === '' ? '' : nameOf(run.state, machine));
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
        ...(one.shown === undefined ? {} : { shown: { address: one.shown.address } }),
    }));
}
