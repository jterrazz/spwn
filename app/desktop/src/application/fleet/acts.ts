import type { Command } from './commands.ts';
import { commandOf } from './commands.ts';
import type { Answer } from './gateway.ts';
import type { Call, Device, Extension, LibraryEntry, Machine, MachineMachinefile, Operation, Rules } from './model.ts';
import { servedOf } from './read.ts';
import { resolveLevel } from './rules.ts';
import { elapsed, gb, NB, plural } from './said.ts';

// value: one line of what an act changes: what is kept, reset or erased, with its tone, and the verb that clears it
// value: (a call, or a page to open) when there is one.
export type Consequence = {
    readonly call?: Call;
    readonly route?: string;
    readonly text: string;
    readonly tone?: 'bad' | 'ok' | 'warn';
    readonly verb?: string;
};

// value: the device's memory around an act: its size, what macOS keeps, what each running machine holds, and the share
// value: the act gives back or takes.
export type Memory = {
    readonly change: { readonly machine: string; readonly size: number; readonly way: 'returns' | 'takes' };
    readonly held: readonly { readonly machine: string; readonly size: number }[];
    readonly kept: number;
    readonly total: number;
};

// value: the before and after drawing of a confirmation (F7 A): the machine as it is, as it will be, and the memory
// value: bar of its device, none when the device's memory is not served.
export type Diagram = {
    readonly after: 'deleted' | 'off' | 'on' | 'rebuilt';
    readonly device: string;
    readonly machine: string;
    readonly memory?: Memory;
};

// value: an act as its confirmation says it (ADR-023): its verb and title, what it is made on, whether it is dangerous,
// value: the name to type, whether something blocks it, its short sentence and its body, what it changes, its
// value: drawing, how long it usually takes, its call, and the command line that call is.
export type Act = {
    readonly blocked: boolean;
    readonly body: string;
    readonly call: Call;
    readonly command: Command;
    readonly consequences: readonly Consequence[];
    readonly danger: boolean;
    readonly diagram?: Diagram;
    readonly sentence: string;
    readonly target: string;
    readonly title: string;
    readonly typed?: string;
    readonly usual?: number;
    readonly verb: string;
};

// value: the port every act goes through: it shows the confirmation and answers what the owner said, or none when he
// value: cancelled. The shell provides one that announces; the overlays provide the sheet.
export type Ask = (act: Act) => Promise<Answer | undefined>;

// value: what an act is said from: the fleet as it was last read.
export type View = {
    readonly devices: readonly Device[];
    readonly extensions?: readonly Extension[];
    readonly lastBackup?: Readonly<Record<string, number>>;
    readonly library: readonly LibraryEntry[];
    readonly machinefiles?: Readonly<Record<string, MachineMachinefile>>;
    readonly now: number;
    readonly operations: readonly Operation[];
    readonly rules?: Rules;
};

type Said = Omit<Act, 'call' | 'command'>;

const text = (call: Call, key: string): string => {
    const value = call.inputs[key];
    return typeof value === 'string' ? value : (value ?? []).join(',');
};

const list = (call: Call, key: string): readonly string[] => {
    const value = call.inputs[key];
    return typeof value === 'string' ? [value] : (value ?? []);
};

function placed(view: View, id: string): { readonly device?: Device; readonly machine?: Machine } {
    for (const device of view.devices) {
        if (device.id === id) {
            return { device };
        }
        const machine = (servedOf(device.machines) ?? []).find((one) => one.id === id);
        if (machine !== undefined) {
            return { device, machine };
        }
    }
    return {};
}

const deviceName = (view: View, id: string): string => placed(view, id).device?.name ?? id;

const running = (view: View, id: string): Operation | undefined =>
    view.operations.find((one) => one.target === id && one.ended === undefined);

function memoryOf(view: View, device: Device | undefined, machine: string, way: 'returns' | 'takes'): Memory | undefined {
    const [total, kept, machines] = [servedOf(device?.memory), servedOf(device?.kept), servedOf(device?.machines)];
    const size = servedOf(machines?.find((one) => one.id === machine)?.memory);
    if (total === undefined || kept === undefined || machines === undefined || size === undefined) {
        return undefined;
    }
    const held = machines.flatMap((one) => {
        const holds = one.power === 'running' || running(view, one.id) !== undefined;
        const memory = servedOf(one.memory);
        return holds && memory !== undefined ? [{ machine: one.id, size: memory }] : [];
    });
    return { change: { machine, size, way }, held, kept, total };
}

function diagramOf(view: View, id: string, after: Diagram['after']): Diagram | undefined {
    const { device } = placed(view, id);
    if (device === undefined) {
        return undefined;
    }
    const memory = memoryOf(view, device, id, after === 'on' ? 'takes' : 'returns');
    return { after, device: device.id, machine: id, ...(memory === undefined ? {} : { memory }) };
}

const plain = (target: string, title: string, verb: string, body: string, more: Partial<Said> = {}): Said => ({
    blocked: false,
    body,
    consequences: [],
    danger: false,
    sentence: body,
    target,
    title,
    verb,
    ...more,
});

const size = (view: View, id: string): string => {
    const memory = servedOf(placed(view, id).machine?.memory);
    return memory === undefined ? 'its memory' : gb(memory);
};

function stop(call: Call, view: View): Said {
    const names = list(call, 'names');
    const [only] = names;
    if (names.length === 1 && only !== undefined) {
        const host = deviceName(view, placed(view, only).device?.id ?? only);
        return plain(only, `Stop ${only}?`, 'Stop', `It shuts down cleanly. Its disk stays; ${host} gets ${size(view, only)} back while it is stopped.`, {
            sentence: 'Its disk stays.',
            usual: 2400,
            ...withDiagram(view, only, 'off'),
        });
    }
    return plain(names.join(' '), `Stop ${plural(names.length, 'machine')}?`, `Stop ${names.length}`, 'Each shuts down cleanly. Their disks stay.', {
        consequences: names.map((name) => ({ text: `${name} · ${deviceName(view, placed(view, name).device?.id ?? name)} gets ${size(view, name)} back` })),
        usual: 2400,
    });
}

function withDiagram(view: View, id: string, after: Diagram['after']): Partial<Said> {
    const diagram = diagramOf(view, id, after);
    return diagram === undefined ? {} : { diagram };
}

function silentOf(view: View, id: string): boolean {
    return placed(view, id).machine?.agent === 'silent';
}

const machinefileName = (view: View, id: string): string => {
    const file = servedOf(placed(view, id).machine?.machinefile);
    return view.library.find((one) => one.id === file)?.name ?? 'its Machinefile';
};

const extrasOf = (view: View, id: string): readonly string[] =>
    (servedOf(view.machinefiles?.[id]?.extras ?? []) ?? []).map((one) => one.name);

const driftOf = (view: View, id: string): readonly { readonly kind: string; readonly name: string; readonly want: string }[] =>
    servedOf(view.machinefiles?.[id]?.drift ?? []) ?? [];

function deleted(view: View, id: string): Said {
    const machine = placed(view, id).machine;
    const operation = running(view, id);
    const word = operation?.label.split(' ')[0];
    const lead = operation === undefined ? '' : `${word} is running; deleting stops it. `;
    const body = operation === undefined ? '' : `${word} is running (${elapsed(view.now - operation.started)} in); deleting stops it. `;
    const backup = view.lastBackup?.[id];
    const disk = servedOf(machine?.disk);
    const user = servedOf(machine?.user);
    return plain(id, `${operation === undefined ? 'Delete' : 'Stop and delete'} ${id}?`, operation === undefined ? 'Delete' : 'Stop and delete', `${body}This cannot be undone.`, {
        consequences: [
            ...(user === undefined ? [] : [{ text: `Used by ${user}` }]),
            { text: disk === undefined ? 'Its disk is erased' : `Its ${gb(disk)} disk is erased`, tone: 'bad' as const },
            ...(backup === undefined
                ? []
                : [{ call: { inputs: { name: id }, name: 'machines.backup' }, text: `Last backup ${new Date(backup).toTimeString().slice(0, 5)} kept 7 days`, verb: 'Back up first…' }]),
        ],
        danger: true,
        sentence: `${lead}This cannot be undone.`,
        typed: id,
        usual: 2000,
        ...withDiagram(view, id, 'deleted'),
    });
}

function applied(call: Call, view: View): Said {
    const machines = list(call, 'machines');
    const [machine] = machines;
    const keep = text(call, 'keep');
    const remove = text(call, 'remove');
    const file = text(call, 'machinefile');
    if (machine !== undefined && keep !== '') {
        return plain(machine, `Keep ${keep} on ${machine}?`, 'Keep', `${keep} stays installed and leaves this list. Its Machinefile does not change.`);
    }
    if (machine !== undefined && remove !== '') {
        return plain(machine, `Remove ${remove} from ${machine}?`, 'Remove', `${remove} was installed by hand; its Machinefile does not declare it.`, { danger: true, usual: 1500 });
    }
    if (file !== '') {
        const entry = view.library.find((one) => servedOf(one.file)?.replace(/^@spwn\//u, '') === file);
        const followers = view.devices.flatMap((d) => [d, ...(servedOf(d.machines) ?? [])]).filter((one) => entry !== undefined && servedOf(one.machinefile) === entry.id).map(({ id }) => id);
        return plain(file, `Apply ${file} to ${plural(followers.length, 'machine')}?`, `Apply to ${plural(followers.length, 'machine')}`, `Bun 1.3 is installed on ${followers.join(', ')}. Nothing else changes.`, { usual: 3000 });
    }
    if (machines.length > 1) {
        return plain(machines.join(' '), `Apply their Machinefile to ${plural(machines.length, 'machine')}?`, `Apply to ${machines.length}`, 'Each is brought back to its Machinefile. What was installed by hand stays.', {
            consequences: machines.map((one) => {
                const count = driftOf(view, one).length;
                return { text: `${one}: ${count > 0 ? plural(count, 'change') : 'in order, nothing to change'}`, tone: count > 0 ? ('warn' as const) : ('ok' as const) };
            }),
            usual: 5800,
        });
    }
    const target = machine ?? '';
    const only = list(call, 'only');
    const all = driftOf(view, target);
    const chosen = only.length > 0 ? all.filter((one) => only.includes(one.name.toLowerCase())) : all;
    const extras = extrasOf(view, target);
    const body =
        chosen.length > 0
            ? `${chosen.map((one) => (one.kind === 'Install' ? `${one.name} ${one.want} is installed` : `${one.name} is updated to ${one.want}`)).join('; ')}.${extras.length > 0 ? ` ${extras.join(', ')}, installed by hand, stays.` : ''}`
            : 'Spwn sets every declared setting again. Nothing else changes.';
    return plain(target, `Apply its Machinefile to ${target}?`, chosen.length > 0 ? `Apply ${plural(chosen.length, 'change')}` : 'Apply', body, { usual: 5800 });
}

function unlinked(view: View, id: string): Said {
    const device = placed(view, id).device;
    const machines = servedOf(device?.machines) ?? [];
    const extensions = view.extensions ?? [];
    const set = extensions.filter((one) => servedOf(one.levels)?.devices[id] !== undefined);
    const backups = servedOf(extensions.find((one) => one.id === 'backups')?.levels);
    const kept = backups !== undefined && resolveLevel(backups, { device: id, id, isDevice: true }, false) !== undefined;
    return plain(id, `Unlink ${device?.name ?? id}?`, 'Unlink', 'Spwn forgets this device. The computer itself is not erased.', {
        blocked: machines.length > 0,
        consequences: [
            ...(machines.length > 0
                ? machines.map((one) => ({ route: `machine/${one.id}/overview`, text: `${one.id} runs here`, tone: 'warn' as const, verb: 'Move or delete it' }))
                : [{ text: 'No machine runs here', tone: 'ok' as const }]),
            ...set.map((one) => ({
                text: `${one.name} is set here; ${plural(machines.length, 'machine')} inherit${machines.length === 1 ? 's' : ''} it`,
                tone: machines.length > 0 ? ('warn' as const) : ('ok' as const),
            })),
            ...(view.extensions === undefined ? [] : [{ text: kept ? 'Its backups stay where they are' : 'No backups kept on it', tone: 'ok' as const }]),
        ],
        danger: true,
        typed: id,
    });
}

// value: each act's words, as the demo's confirmations say them (demo v9, src/js/main.js `A`).
const SAID: Readonly<Record<string, (call: Call, view: View) => Said>> = {
    'accounts.sign-in': (call) =>
        plain(text(call, 'on'), `Sign ${text(call, 'on')} in to GitHub?`, 'Sign in', "A browser opens to sign in. The token goes to the vault, never to the machine's disk.", { usual: 2500 }),
    'checks.run': (call, view) => {
        const machine = text(call, 'machine');
        const only = text(call, 'only');
        if (only === '') {
            return plain(machine, `Check ${machine} now?`, 'Check now', 'Spwn reads every setting of its Machinefile once more. Nothing on it changes.', { usual: 1500 });
        }
        const checks = servedOf(view.machinefiles?.[machine]?.checks ?? []) ?? [];
        const name = checks.find((one) => one.id === only)?.name ?? only;
        return plain(machine, `Check ${name} again?`, 'Check again', `Spwn reads this setting on ${machine} once more. Nothing on it changes.`, { usual: 1000 });
    },
    'devices.forget': (call, view) => unlinked(view, text(call, 'device')),
    'devices.reach': (call, view) =>
        plain(text(call, 'device'), `Try to reach ${deviceName(view, text(call, 'device'))} now?`, 'Try now', 'Spwn calls it over the tailnet once more. Nothing on it changes.', { usual: 1500 }),
    'images.update': (call) =>
        plain(text(call, 'image'), 'Update the macOS system image?', 'Update', 'New machines will start from the latest macOS. No existing machine changes.', { usual: 4000 }),
    'machinefile.apply': applied,
    'machines.backup': (call) =>
        plain(text(call, 'name'), `Back up ${text(call, 'name')} now?`, 'Back up', 'A copy of its own data is made; it keeps running.', { usual: 4000 }),
    'machines.delete': (call, view) => deleted(view, text(call, 'name')),
    'machines.keep': (call) =>
        plain(text(call, 'name'), `Keep ${text(call, 'name')} past tonight?`, 'Keep it', 'Nightly upkeep will not delete it; it becomes Kept. The rule stays on for every other bench.'),
    'machines.rebuild': (call, view) => {
        const id = text(call, 'name');
        const from = machinefileName(view, id);
        const extras = extrasOf(view, id);
        return plain(id, `Rebuild ${id}?`, 'Rebuild', `Its disk is erased and made again from ${from}.`, {
            consequences: [
                { text: 'Kept: its name, its address and its extension values', tone: 'ok' },
                { text: `Reset: everything on its disk${extras.length > 0 ? `, including ${extras.join(', ')} installed by hand` : ''}`, tone: 'bad' },
            ],
            danger: true,
            sentence: `Made again from ${from}.`,
            typed: id,
            usual: 5100,
            ...withDiagram(view, id, 'rebuilt'),
        });
    },
    'machines.restart': (call, view) => {
        const id = text(call, 'name');
        const silent = silentOf(view, id);
        return plain(
            id,
            `Restart ${id}?`,
            'Restart',
            silent
                ? 'It has stopped answering. A restart asks it to shut down, then starts it again; nothing on its disk is lost.'
                : 'It shuts down cleanly and starts again; nothing on its disk is lost.',
            { sentence: silent ? 'It stopped answering. Nothing on its disk is lost.' : 'Nothing on its disk is lost.', usual: 4500, ...withDiagram(view, id, 'on') },
        );
    },
    'machines.start': (call, view) => {
        const id = text(call, 'name');
        const host = deviceName(view, placed(view, id).device?.id ?? id);
        return plain(id, `Start ${id}?`, 'Start', `It boots from its disk and takes ${size(view, id)} of ${host}'s memory. Nothing else changes.`, {
            sentence: 'It boots from its disk.',
            usual: 4400,
            ...withDiagram(view, id, 'on'),
        });
    },
    'machines.stop': stop,
    'rules.disable': (call, view) => ruled(call, view, false),
    'rules.enable': (call, view) => ruled(call, view, true),
    'settings.set': (call, view) => {
        const level = text(call, 'for');
        if (text(call, 'name') === 'awake' && text(call, 'value') === 'off') {
            return plain(level, `Stop keeping ${deviceName(view, level)} awake?`, 'Stop keeping awake', 'It may sleep when idle; its running machines pause while it sleeps.');
        }
        return plain(level, `Set ${text(call, 'name')} for ${level === 'all' ? 'All machines' : deviceName(view, level)}?`, 'Set', `${text(call, 'value')}.`);
    },
    'settings.unset': (call, view) => {
        const extension = view.extensions?.find((one) => one.id === text(call, 'name'));
        const level = text(call, 'for');
        return plain(level, `Remove ${extension?.name ?? text(call, 'name')} for ${level === 'all' ? 'All machines' : deviceName(view, level)}?`, 'Remove', 'Each machine below falls back to the level above, or loses the value.', { danger: true });
    },
    'storage.free': (call, view) =>
        plain(text(call, 'device'), `Free 41${NB}GB on ${deviceName(view, text(call, 'device'))}?`, `Free 41${NB}GB`, 'These are deleted. No machine uses them.', {
            consequences: [{ text: `macos-sequoia-base, a system image · ${gb(38)}` }, { text: `The disk left by tmp-bench3 · ${gb(3)}` }],
            danger: true,
            usual: 3000,
        }),
    'upkeep.set': (call) => plain('upkeep', `Run Nightly upkeep at ${text(call, 'at')}?`, 'Change', `Nightly upkeep runs at ${text(call, 'at')}.`),
};

function ruled(call: Call, view: View, on: boolean): Said {
    const index = Number(text(call, 'rule')) - 1;
    const sentence = view.rules?.rules[index]?.sentence ?? '';
    return plain(text(call, 'rule'), `${on ? 'Turn on' : 'Turn off'} this rule?`, on ? 'Turn on' : 'Turn off', sentence);
}

// value: an act no table names: its verb from its call, its target the input that names one.
function named(call: Call): Said {
    const verb = call.name.split('.').at(-1) ?? call.name;
    const word = `${verb.charAt(0).toUpperCase()}${verb.slice(1).replaceAll('-', ' ')}`;
    const key = ['name', 'machine', 'device', 'on'].find((one) => text(call, one) !== '');
    const target = key === undefined ? '' : text(call, key);
    const title = key === 'on' ? `${word} on ${target}?` : target === '' ? `${word}?` : `${word} ${target}?`;
    return plain(target, title, word, '');
}

// invariant: every act is said from its call and the fleet last read, and its command line is formed by commandOf
// alone; a call the source does not carry keeps its words and draws its button closed.
export function actOf(call: Call, view: View, built: (name: string) => boolean): Act {
    const said = SAID[call.name]?.(call, view) ?? named(call);
    return { ...said, call, command: commandOf(call, built) };
}
