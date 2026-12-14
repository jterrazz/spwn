import type {
    Call,
    Device,
    Drift,
    Extension,
    Image,
    Leftover,
    LibraryEntry,
    Machine,
    MachineMachinefile,
    Operation,
    Rules,
} from './model.ts';
import type { Served } from './read.ts';
import { servedOf, UNSERVED } from './read.ts';
import { gb } from './said.ts';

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
    readonly change: {
        readonly machine: string;
        readonly size: number;
        readonly way: 'returns' | 'takes';
    };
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

// value: what a confirmation says (ADR-023): its verb and title, what it is made on, whether it is dangerous, the name
// value: to type, whether something blocks it, its short sentence and its body, what it changes, its drawing, and how
// value: long it usually takes.
export type Said = {
    readonly blocked: boolean;
    readonly body: string;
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

// value: a machine's last backup: when it was made, and for how many days it is kept.
export type Backup = { readonly at: number; readonly days: Served<number> };

// value: what an act is said from: the fleet as it was last read, and how long each act usually takes as the source
// value: says (the fixture alone says it).
export type View = {
    readonly devices: readonly Device[];
    readonly extensions?: readonly Extension[];
    readonly images?: readonly Image[];
    readonly lastBackup?: Readonly<Record<string, Backup>>;
    readonly leftovers?: Served<readonly Leftover[]>;
    readonly library: readonly LibraryEntry[];
    readonly machinefiles?: Readonly<Record<string, MachineMachinefile>>;
    readonly now: number;
    readonly operations: readonly Operation[];
    readonly rules?: Rules;
    readonly usual?: (call: Call) => Served<number>;
};

export type Words = { readonly body: string; readonly title: string; readonly verb: string };

// value: a confirmation of what is not dangerous, its sentence its body unless it says another.
export function plain(target: string, words: Words, more: Partial<Said> = {}): Said {
    return {
        blocked: false,
        consequences: [],
        danger: false,
        sentence: words.body,
        target,
        ...words,
        ...more,
    };
}

export function text(call: Call, key: string): string {
    const value = call.inputs[key];
    return typeof value === 'string' ? value : (value ?? []).join(',');
}

export function list(call: Call, key: string): readonly string[] {
    const value = call.inputs[key];
    return typeof value === 'string' ? [value] : (value ?? []);
}

export function placed(
    view: View,
    id: string,
): { readonly device?: Device; readonly machine?: Machine } {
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

// value: the name of the device a machine runs on, or of the device itself.
export const deviceName = (view: View, id: string): string => placed(view, id).device?.name ?? id;

export const running = (view: View, id: string): Operation | undefined =>
    view.operations.find((one) => one.target === id && one.ended === undefined);

export function size(view: View, id: string): string {
    const memory = servedOf(placed(view, id).machine?.memory);
    return memory === undefined ? 'its memory' : gb(memory);
}

function memoryOf(
    view: View,
    device: Device,
    machine: string,
    way: 'returns' | 'takes',
): Memory | undefined {
    const [total, kept, machines] = [
        servedOf(device.memory),
        servedOf(device.kept),
        servedOf(device.machines),
    ];
    const share = servedOf(machines?.find((one) => one.id === machine)?.memory);
    if (
        total === undefined ||
        kept === undefined ||
        machines === undefined ||
        share === undefined
    ) {
        return undefined;
    }
    const held = machines.flatMap((one) => {
        const holds = one.power === 'running' || running(view, one.id) !== undefined;
        const memory = servedOf(one.memory);
        return holds && memory !== undefined ? [{ machine: one.id, size: memory }] : [];
    });
    return { change: { machine, size: share, way }, held, kept, total };
}

// value: the drawing of an act on a machine, as a part of what it says; nothing when the machine is not found.
export function drawn(view: View, id: string, after: Diagram['after']): Partial<Said> {
    const { device } = placed(view, id);
    if (device === undefined) {
        return {};
    }
    const memory = memoryOf(view, device, id, after === 'on' ? 'takes' : 'returns');
    return {
        diagram: {
            after,
            device: device.id,
            machine: id,
            ...(memory === undefined ? {} : { memory }),
        },
    };
}

export function machinefileName(view: View, id: string): string {
    const file = servedOf(placed(view, id).machine?.machinefile);
    return view.library.find((one) => one.id === file)?.name ?? 'its Machinefile';
}

export const extrasOf = (view: View, id: string): readonly string[] =>
    (servedOf(view.machinefiles?.[id]?.extras ?? []) ?? []).map((one) => one.name);

// value: the programs that differ on a machine, or none when its Machinefile's drift is not served.
export const servedDrift = (view: View, id: string): readonly Drift[] | undefined =>
    servedOf(view.machinefiles?.[id]?.drift ?? UNSERVED);

// value: what applying does to one program that differs.
export const changeOf = (program: Drift): string =>
    program.kind === 'Install'
        ? `${program.name} ${program.want} is installed`
        : `${program.name} is updated to ${program.want}`;

export const driftOf = (view: View, id: string): readonly Drift[] => servedDrift(view, id) ?? [];
