import { useMemo } from 'react';

import type { Fleet } from '../../../../application/fleet/gateway.ts';
import type {
    Device,
    Extension,
    LibraryEntry,
    Machine,
    MachineChecks,
    Need,
    Operation,
} from '../../../../application/fleet/model.ts';
import { isUnserved, servedOf } from '../../../../application/fleet/read.ts';
import type { Read, Served } from '../../../../application/fleet/read.ts';
import {
    askedBy,
    askingTone,
    awayOf,
    engineName,
    ghostPose,
    heldBy,
    machineState,
} from '../../../../application/fleet/rules.ts';
import { actNamed } from '../../../../application/fleet/underway.ts';
import { seatName } from '../../../../application/fleet/viewed.ts';
import type { EngineLine } from '../../../../application/gateway/engine.ts';
import { headingOf } from '../pages/library/title.ts';
import type { Pose } from '../parts/ghost.tsx';
import { machineIcon } from '../parts/machine-icon.ts';
import { useRead } from './context.tsx';
import { tabOf } from './modules.ts';
import { othersUnread } from './stale.tsx';
import type { Running, ShellView, Spawning, TreeDevice, TreeMachine } from './view.ts';

export type Heard = {
    readonly devices: Read<readonly Device[]>;
    readonly engine: Read<EngineLine>;
    readonly extensions: Read<readonly Extension[]>;
    readonly health: Read<Served<readonly MachineChecks[]>>;
    readonly library: Read<readonly LibraryEntry[]>;
    readonly needs: Read<readonly Need[]>;
    readonly operations: Read<readonly Operation[]>;
};

function valueOf<T>(read: Read<T>): T | undefined {
    return read.kind === 'read' ? read.value : undefined;
}

function spawningOf(operation: Operation | undefined, now: number): Spawning | undefined {
    if (operation === undefined || !operation.spawn) {
        return undefined;
    }
    // value: an unserved usual time weighs its segment as one share; it never measures progress.
    const steps = operation.steps.map((step) => ({
        name: step.name,
        usually: servedOf(step.usual) ?? 1,
    }));
    const started = servedOf(operation.stepStarted);
    const usual = servedOf(operation.steps[operation.step]?.usual);
    // invariant: the current segment fills only from a served start and a served usual time; otherwise it stays empty.
    const running = started === undefined || usual === undefined ? 0 : (now - started) / usual;
    return {
        at: operation.step,
        done: 'Spawned',
        label: operation.label,
        running,
        steps,
    };
}

// value: how long after a spawn completed its machine's dot still ripples, as the demo's justSpawned; one made stopped
// value: has the dot of a stopped machine.
const RIPPLE_MS = 1200;

function spawnedOf(id: string, operations: readonly Operation[], now: number): boolean {
    return operations.some(
        (one) =>
            one.spawn &&
            one.target === id &&
            one.ended !== undefined &&
            one.step >= one.steps.length &&
            now - one.ended < RIPPLE_MS,
    );
}

type Around = {
    readonly failing: ReadonlySet<string>;
    readonly heard: Heard;
    readonly now: number;
    readonly running: readonly Operation[];
};

function machineOf(machine: Machine, device: Device, around: Around): TreeMachine {
    const operation = heldBy(around.running, machine.id);
    const state = machineState(machine, device, operation);
    const asks = askedBy(valueOf(around.heard.needs), machine.id, around.failing.has(machine.id));
    const spawning = spawningOf(operation, around.now);
    const spawned =
        machine.power === 'running' &&
        spawnedOf(machine.id, valueOf(around.heard.operations) ?? [], around.now);
    return {
        mac: machine.system === 'macos',
        icon: machineIcon(machine, valueOf(around.heard.library) ?? []),
        id: machine.id,
        ...(machine.maker === undefined ? {} : { maker: machine.maker }),
        name: machine.name,
        ...(spawned ? { spawned } : {}),
        ...(spawning === undefined ? {} : { spawning }),
        tone: askingTone(state, asks !== undefined),
        word: state.label,
    };
}

function deviceOf(device: Device, around: Around): TreeDevice {
    return {
        id: device.id,
        local: device.local,
        machines: (servedOf(device.machines) ?? []).map((machine) =>
            machineOf(machine, device, around),
        ),
        name: device.name,
        reach: servedOf(device.reach) ?? 'unmeasured',
        ...(servedOf(device.machines) === undefined ? { unlisted: true } : {}),
        ...(device.reach === 'away' ? { word: awayOf(device) } : {}),
    };
}

function failingOf(health: Read<Served<readonly MachineChecks[]>>): ReadonlySet<string> {
    const checks = valueOf(health);
    const machines = checks === undefined || isUnserved(checks) ? [] : checks;
    return new Set(
        machines
            .filter((one) => one.checks.some((check) => check.state === 'fail'))
            .map((one) => one.machine),
    );
}

function namesOf(
    items: readonly { readonly id: string; readonly name: string }[],
): Readonly<Record<string, string>> {
    return Object.fromEntries(items.map((item) => [item.id, item.name]));
}

// invariant: needs not yet read are unmeasured: the ghost breathes idle, never sleeps as if nothing waited.
function poseOf(operations: readonly Operation[], needs: Read<readonly Need[]>): Pose {
    const pose = ghostPose(operations, valueOf(needs) ?? []);
    return needs.kind === 'read' || pose === 'fill' ? pose : 'breath';
}

function connection(heard: Heard, operations: readonly Operation[]): ShellView['engine'] {
    const line = valueOf(heard.engine) ?? { state: 'connecting' };
    const starting = line.state === 'running' && heard.devices.kind !== 'read';
    return {
        ...(line.state === 'absent' ? { absent: line } : {}),
        pose: starting ? 'breath' : poseOf(operations, heard.needs),
        said: starting
            ? heard.devices.kind === 'unread'
                ? heard.devices.said
                : 'Reading machines'
            : engineName(line, 0),
    };
}

// value: whether the list of the devices has something to say above every page: it is old, or part of it is unread.
function noticed(devices: Heard['devices']): boolean {
    return (
        (devices.kind === 'read' && devices.kept) ||
        devices.kind === 'unread' ||
        othersUnread(devices)
    );
}

// value: whether a machine not listed may only be one not read yet; a list read before that cannot be read again is final.
const isReading = (devices: Heard['devices']): boolean =>
    devices.kind !== 'read' || (devices.kept && devices.refresh?.kind !== 'unread');

// value: the acts of this window its rows already say, which the engine has not listed yet.
const askedIn = (devices: readonly Device[], running: readonly Operation[]): readonly Running[] =>
    devices
        .flatMap((device) => servedOf(device.machines) ?? [])
        .flatMap(({ doing, id, name }) =>
            doing === undefined || running.some((one) => one.target === id)
                ? []
                : [{ label: `${name} · ${doing}`, target: id }],
        );

export function shellOf(heard: Heard, now: number): ShellView {
    const operations = valueOf(heard.operations) ?? [];
    const running = operations.filter((one) => one.ended === undefined);
    const needs = valueOf(heard.needs) ?? [];
    const around: Around = { failing: failingOf(heard.health), heard, now, running };
    return {
        ...(noticed(heard.devices) ? { refreshing: heard.devices } : {}),
        ...(isReading(heard.devices) ? { reading: true as const } : {}),
        devices: (valueOf(heard.devices) ?? []).map((device) => deviceOf(device, around)),
        engine: connection(heard, operations),
        ...(heard.extensions.kind === 'waiting' && heard.devices.kind === 'read'
            ? { readingExtensions: true as const }
            : {}),
        extensions: namesOf(
            (valueOf(heard.extensions) ?? [])
                .filter((one) => one.tab)
                .map((one) => ({ ...one, id: tabOf(one.id) })),
        ),
        machinefiles: namesOf(
            (valueOf(heard.library) ?? []).map((one) => ({ id: one.id, name: headingOf(one) })),
        ),
        // value: needs not yet read are unmeasured: the badge says a dash and the ghost's name claims no count.
        now: heard.needs.kind === 'read' ? needs.length : null,
        running: [
            ...running.map((one) => ({
                label:
                    one.target === ''
                        ? one.label
                        : actNamed(one.label, (id) =>
                              seatName({ devices: valueOf(heard.devices) ?? [] }, id),
                          ),
                target: one.target,
                ...(one.target === '' && !one.spawn ? { image: true as const } : {}),
            })),
            ...askedIn(valueOf(heard.devices) ?? [], running),
        ],
    };
}

export function useShellView(fleet: Fleet, clock: () => number): ShellView {
    const devices = useRead(fleet.devices);
    const engine = useRead(fleet.engine);
    const extensions = useRead(fleet.extensions);
    const health = useRead(fleet.health);
    const library = useRead(fleet.library);
    const needs = useRead(fleet.needs);
    const operations = useRead(fleet.operations);
    return useMemo(
        () => shellOf({ devices, engine, extensions, health, library, needs, operations }, clock()),
        [devices, engine, extensions, health, library, needs, operations, clock],
    );
}
