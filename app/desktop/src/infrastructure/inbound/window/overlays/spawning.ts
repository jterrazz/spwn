import { program } from '@spwn/core/extension/display';

import { followWords } from '../../../../application/fleet/commands.ts';
import type { CreationDefaults, Job } from '../../../../application/fleet/gateway.ts';
import type { Call, Device, LibraryEntry } from '../../../../application/fleet/model.ts';
import { servedOf } from '../../../../application/fleet/read.ts';
import { creationSource, freeMemory, spawnsOn } from '../../../../application/fleet/rules.ts';
import { gb } from '../../../../application/fleet/said.ts';
import type { View } from '../../../../application/fleet/viewed.ts';
import { headingOf, identity } from '../pages/library/title.ts';
import { blocked, gib } from './limits.ts';
import { machinesOf } from './read.ts';

// value: what the spawn sheet holds while the owner fills it: the Machinefile, the device, the name typed (empty for
// value: the one proposed), its overrides, how many, and whether it is spawning.
export type Spawn = {
    readonly batch?:
        | undefined
        | { readonly created: readonly string[]; readonly remaining: readonly string[] };
    readonly count: number;
    readonly device: string;
    readonly request: symbol | undefined;
    readonly machinefile: string;
    readonly name: string;
    // value: nobody chose it yet: the window proposes it, and may propose better once it knows more.
    readonly proposed?: boolean;
    readonly refusal?: string;
    readonly options?: CreationDefaults | undefined;
    readonly reread?: { readonly file: string; readonly job: Job | undefined };
};

// value: the most machines one spawn makes.
export const MOST = 3;

// value: images and Machinefiles a machine can be spawned from, except entries marked for the host.
export function spawnable(view: View): readonly LibraryEntry[] {
    return view.library.filter((entry) => creationSource(entry) && servedOf(entry.icon) !== 'host');
}

// value: the name of the image an entry is, as the engine lists it.
export const imageOf = (entry: LibraryEntry): string => entry.id.split('/').at(-1) ?? entry.id;

// invariant: an image is on this Mac only when it was read there; one that was not read may be a download.
export const isHere = (view: View, image: string | undefined): boolean =>
    view.images?.some(
        (one) => one.name === image && (one.state === 'here' || one.state === 'older'),
    ) === true;

// value: an image known not to be on this Mac: one not read yet may be.
export const isMissing = (view: View, image: string | undefined): boolean =>
    view.images !== undefined && image !== undefined && !isHere(view, image);

// value: the first image on this Mac that fits, which downloads nothing.
export const hereIn = (view: View): LibraryEntry | undefined =>
    spawnable(view).find(
        (one) =>
            one.kind === 'image' && isHere(view, imageOf(one)) && fitOf(view, one)?.fits !== false,
    );

// value: the devices a machine can be spawned on: those that answer.
export const reachable = (view: View): readonly Device[] => view.devices.filter(spawnsOn);

export const freeOn = (view: View, device: Device): number | undefined =>
    freeMemory(device, view.operations);

// value: the name a Machinefile proposes: its file's own name, numbered from 1 past every machine that has it.
export function slugOf(entry: LibraryEntry): string {
    const file = servedOf(entry.file) ?? entry.id;
    return file.replace(/^@spwn\//u, '').replace(/\.yaml$/u, '');
}

function fold(name: string): string {
    return name
        .normalize('NFC')
        .trim()
        .replaceAll(/\p{Zs}+/gu, ' ')
        .toLowerCase()
        .normalize('NFC');
}

function taken(view: View): ReadonlySet<string> {
    return new Set(machinesOf(view).flatMap(({ machine }) => [machine.id, fold(machine.name)]));
}

export function freshName(view: View, entry: LibraryEntry): string {
    const names = taken(view);
    const stem = normalName(slugOf(entry)).replace(/-$/u, '') || 'machine';
    let at = 1;
    while (names.has(`${stem}-${String(at)}`)) {
        at += 1;
    }
    return `${stem}-${String(at)}`;
}

// invariant: a proposed name keeps lowercase letters, digits and single dashes, and never starts with a dash.
export function normalName(typed: string): string {
    return typed
        .toLowerCase()
        .replaceAll(/[^a-z0-9-]+/gu, '-')
        .replaceAll(/-{2,}/gu, '-')
        .replace(/^-/u, '');
}

export function namesOf(view: View, entry: LibraryEntry, spawn: Spawn): readonly string[] {
    if (spawn.batch !== undefined) {
        return spawn.batch.remaining;
    }
    const base = spawn.name === '' ? freshName(view, entry) : spawn.name;
    if (spawn.count === 1) {
        return [base];
    }
    const numbered = /^(?<stem>.*?)-(?<at>\d+)$/u.exec(base)?.groups;
    const stem = numbered?.stem ?? base;
    const start = Number(numbered?.at ?? 1);
    return Array.from({ length: spawn.count }, (_, at) => `${stem}-${String(start + at)}`);
}

// invariant: a watch update never renumbers a submitted batch. A retry drops only the successful prefix.
export function submitting(view: View, entry: LibraryEntry, spawn: Spawn) {
    const remaining = namesOf(view, entry, spawn);
    const batch = spawn.batch ?? { created: [], remaining };
    return { ...spawn, batch, name: remaining[0] ?? '', refusal: '', request: Symbol('spawn') };
}

export function refusedSpawn(
    pending: ReturnType<typeof submitting>,
    said: string,
    completed = 0,
    unfollowed = false,
) {
    const names = pending.batch.remaining;
    const made = [...pending.batch.created, ...names.slice(0, completed)];
    const remaining = names.slice(completed);
    const kept = unfollowed ? made.at(-1) : undefined;
    const recovery =
        kept === undefined
            ? ''
            : `. To make ${kept} follow its Machinefile, run ${program} ${followWords(pending.machinefile, kept)}`;
    return {
        ...pending,
        batch: { created: made, remaining },
        count: remaining.length,
        name: remaining[0] ?? '',
        refusal: made.length === 0 ? said : `Created ${made.join(', ')}. ${said}${recovery}`,
        request: undefined,
    };
}

export function editedSpawn(before: Spawn, next: Spawn): Spawn {
    const same =
        before.name === next.name &&
        before.count === next.count &&
        before.machinefile === next.machinefile;
    return { ...next, batch: same ? before.batch : undefined, refusal: '' };
}

// value: what the sheet says of what it would spawn: the names, the first one that exists and the next free one,
// value: the memory it needs and the device's free memory (unmeasured when not served), and whether it is refused.
export type Weighed = {
    readonly alternative?: string;
    readonly bad: boolean;
    readonly reason?: string;
    readonly free?: number;
    readonly names: readonly string[];
    readonly need?: number;
    readonly over: boolean;
    readonly taken?: string;
};

function alternativeOf(existing: ReadonlySet<string>, clash: string): string {
    const stem = clash.replace(/-\d+$/u, '');
    let at = 2;
    while (existing.has(fold(`${stem}-${String(at)}`))) {
        at += 1;
    }
    return `${stem}-${String(at)}`;
}

function needOf(entry: LibraryEntry, count: number): number | undefined {
    const memory = servedOf(entry.memory);
    return memory === undefined ? undefined : memory * count;
}

export function weighed(view: View, entry: LibraryEntry, spawn: Spawn): Weighed {
    const names = namesOf(view, entry, spawn);
    const existing = taken(view);
    const clash =
        spawn.request === undefined ? names.find((one) => existing.has(fold(one))) : undefined;
    const device = view.devices.find((one) => one.id === spawn.device);
    const free = device === undefined ? undefined : freeOn(view, device);
    const memory = spawn.options?.memory;
    const need = memory === undefined ? needOf(entry, spawn.count) : gib(memory) * spawn.count;
    const over = free !== undefined && need !== undefined && need > free;
    const reason = blocked(spawn, names, clash, over);
    return {
        bad: reason !== undefined,
        ...(reason === undefined ? {} : { reason }),
        names,
        over,
        ...(clash === undefined
            ? {}
            : { alternative: alternativeOf(existing, clash), taken: clash }),
        ...(free === undefined ? {} : { free }),
        ...(need === undefined ? {} : { need }),
    };
}

export function sourceOf(entry: LibraryEntry, spawn: Spawn, source: 'engine' | 'fixture'): string {
    if (source === 'fixture') {
        return slugOf(entry);
    }
    return entry.kind === 'image' ? (spawn.options?.image ?? imageOf(entry)) : entry.id;
}

// value: the call a spawn is, its command line formed from it by commandOf.
export function spawnCall(
    view: View,
    entry: LibraryEntry,
    spawn: Spawn,
    source: 'engine' | 'fixture',
): Call {
    const names = namesOf(view, entry, spawn);
    const selected = sourceOf(entry, spawn, source);
    const origin = entry.kind === 'image' ? { image: selected } : { from: selected };
    return {
        inputs: {
            count: String(spawn.count),
            ...(source === 'engine' ? { ...origin, ...spawn.options } : { machinefile: selected }),
            name: names[0] ?? '',
            names,
            on: spawn.device,
        },
        name: 'machines.create',
    };
}

// value: whether a Machinefile fits a device that answers: the roomiest one it fits on, or what it needs and the most
// value: any device has free; nothing said when its memory or the devices' are not served.
export type Fit =
    | { readonly device: string; readonly fits: true }
    | { readonly fits: false; readonly said: string };

export function fitOf(view: View, entry: LibraryEntry): Fit | undefined {
    const memory = servedOf(entry.memory);
    const frees = reachable(view).flatMap((device) => {
        const free = freeOn(view, device);
        return free === undefined ? [] : [{ device: device.id, free }];
    });
    if (memory === undefined || frees.length === 0) {
        return undefined;
    }
    const roomiest = frees.toSorted((a, b) => b.free - a.free)[0];
    if (roomiest !== undefined && roomiest.free >= memory) {
        return { device: roomiest.device, fits: true };
    }
    const best = Math.max(0, roomiest?.free ?? 0);
    return { fits: false, said: `Needs ${gb(memory)}, ${gb(best)} free` };
}

// value: the job a Machinefile is for: "Software developer", not "Software developer's computer".
export const jobName = (entry: LibraryEntry): string =>
    headingOf(entry).replace(/(?:['’]s)? computer$/u, '');

export const targetOf = (entry: LibraryEntry): string =>
    servedOf(entry.shipped) === undefined ? identity(entry).target : entry.name;

export type PlanLine = { readonly items: readonly string[]; readonly title: string };

export function planOf(entry: LibraryEntry, device: string, count: number): readonly PlanLine[] {
    const fromFile = entry.kind === 'machinefile';
    return [
        {
            title: `Creates ${count === 1 ? 'a stopped machine' : `${String(count)} stopped machines`} on ${device}`,
            items: [
                fromFile
                    ? 'Follows this Machinefile. Its schedule may run later.'
                    : 'Keeps the disk until you delete the machine.',
            ],
        },
        {
            title: 'After creation',
            items: [
                fromFile
                    ? 'Start, review the plan, approve changes, then run checks.'
                    : 'Start the machine. Choose a Machinefile to install software and run checks.',
            ],
        },
    ];
}
