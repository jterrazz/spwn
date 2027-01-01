import type { Folder } from './gateway.ts';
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
    Rule,
    Rules,
} from './model.ts';
import type { Served } from './read.ts';
import { servedOf, UNSERVED } from './read.ts';
import { heldBy } from './rules.ts';
import { checkNamed, gb } from './said.ts';

// value: one line of what an act changes: what is kept, reset or erased, with its tone, and the verb that clears it
// value: (a call, or a page to open) when there is one.
export type Consequence = {
    readonly note?: string;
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
    readonly name: string;
};

// value: what a confirmation says: its verb and title, what it is made on, whether it is dangerous, the name
// value: to type, whether something blocks it, its short sentence and its body, what it changes, the exact steps behind
// value: it and their file when those are said plainly, its drawing, and how long it usually takes.
export type Said = {
    // value: an act that changes nothing runs on its press, with no question.
    readonly asks?: false;
    readonly blocked: boolean;
    readonly body: string;
    readonly consequences: readonly Consequence[];
    readonly danger: boolean;
    readonly diagram?: Diagram;
    readonly exact?: readonly string[];
    readonly file?: string;
    // value: a value this act sets that nobody should read over a shoulder.
    readonly secret?: string;
    readonly sentence: string;
    readonly target: string;
    readonly title: string;
    readonly typed?: string;
    readonly usual?: number;
    readonly verb: string;
};

// value: what an act is said from: the fleet as it was last read, and how long each act usually takes as the source
// value: says.
export type View = {
    readonly devices: readonly Device[];
    readonly extensions?: readonly Extension[];
    readonly folders?: readonly Folder[];
    readonly images?: readonly Image[];
    readonly leftovers?: Served<readonly Leftover[]>;
    readonly library: readonly LibraryEntry[];
    readonly machinefiles?: Readonly<Record<string, MachineMachinefile>>;
    readonly now: number;
    readonly operations: readonly Operation[];
    readonly rules?: Rules;
    readonly usual?: (call: Call, part?: string) => Served<number>;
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

function selectedRule(call: Call, view: View): Rule | undefined {
    return view.rules?.rules[Number(text(call, 'rule')) - 1];
}

// invariant: the displayed command and approval refer to the same rule as the switch, even if the list changes.
export function switched(call: Call, view: View): Call {
    if (call.name !== 'rules.enable' && call.name !== 'rules.disable') {
        return call;
    }
    const rule = selectedRule(call, view);
    if (rule?.id === undefined) {
        return call;
    }
    return {
        ...call,
        inputs: { ...call.inputs, rule: rule.id },
        ...(call.name === 'rules.enable' && rule.caveat !== undefined
            ? { ruleNeedsYes: true }
            : {}),
    };
}

export function ruled(call: Call, view: View, on: boolean): Said {
    const rule = selectedRule(call, view);
    const sentence = rule?.sentence ?? '';
    const caveat = on ? rule?.caveat : undefined;
    const body = caveat === undefined ? sentence : `${sentence} ${caveat}`;
    const verb = on ? 'Turn on' : 'Turn off';
    return plain(
        text(call, 'rule'),
        { body, title: `${verb} this rule?`, verb },
        { danger: caveat !== undefined },
    );
}

export function placed(
    view: Pick<View, 'devices'>,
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

// value: a machine as its person calls it: the engine is asked by its id, which a question never says.
export const machineName = (view: View, id: string): string => placed(view, id).machine?.name ?? id;

// value: a machine or a device as its person calls it: the one function that names either from its id, wherever the
// value: window says one.
export const seatName = (view: Pick<View, 'devices'>, id: string): string => {
    const { device, machine } = placed(view, id);
    return machine?.name ?? device?.name ?? id;
};

export const running = (view: View, id: string): Operation | undefined =>
    heldBy(view.operations, id);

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
export function drawn(
    view: View,
    id: string,
    after: Diagram['after'],
    name = machineName(view, id),
): Partial<Said> {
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
            name,
            ...(memory === undefined ? {} : { memory }),
        },
    };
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

export function guestRule(call: Call, view: View): Said {
    const id = text(call, 'machine');
    const sentence = view.rules?.rules.find((one) => one.id === text(call, 'rule'))?.sentence;
    const mode = text(call, 'choice');
    const change = mode === 'inherit' ? 'Follow the fleet default' : `Turn ${mode}`;
    return plain(id, {
        title: `${change} for ${seatName(view, id)}?`,
        verb: change,
        body: sentence ?? text(call, 'rule'),
    });
}

export function cancelling(call: Call): Said {
    return plain(
        text(call, 'id'),
        {
            title: 'Cancel this operation?',
            verb: 'Cancel operation',
            body: 'Work already done can remain on disk.',
        },
        { danger: true },
    );
}

export function checked(call: Call, view: View): Said {
    const [machine, only] = [text(call, 'machine'), text(call, 'only')];
    if (only === '') {
        return plain(machine, {
            body: 'Spwn reads every setting of its Machinefile once more. Nothing on it changes.',
            title: `Check ${seatName(view, machine)} now?`,
            verb: 'Check now',
        });
    }
    const found = (servedOf(view.machinefiles?.[machine]?.checks ?? []) ?? []).find(
        (one) => one.id === only,
    );
    const name =
        found?.area === 'Programs' ? found.name : checkNamed(found?.name ?? only, view.library);
    return plain(machine, {
        body: `Spwn reads this setting on ${seatName(view, machine)} once more. Nothing on it changes.`,
        title: `Check ${name} again?`,
        verb: 'Check again',
    });
}
