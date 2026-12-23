import type { Disk, System } from '../../../../application/fleet/model.ts';
import type { Proof } from '../../../../application/fleet/shown.ts';
import type { Told } from '../watched.ts';
import { everyOf, isObject, textOf, unreadOf } from './asked.ts';

// value: one machine of a Fleet document (core/machine/machine/contract/documents.ts, `Machine`).
export type Listed = {
    readonly disk?: number;
    readonly ephemeral?: boolean;
    readonly id: string;
    readonly kind?: string;
    readonly name: string;
    readonly state: string;
    readonly system?: System;
    readonly title?: string;
};

// value: what machines.show adds to a machine (`Detail`): its processors and its memory in megabytes.
export type Shown = {
    readonly cpus?: number;
    readonly leftover?: Disk;
    readonly memory?: number;
    readonly proof?: Proof;
};

// value: the kind the engine gives the Mac it runs on, which the window draws as this device.
export const THIS_DEVICE = 'this-mac';

const SAID = 'the engine answered machines this desktop cannot read';

// value: an optional field is absent or of its kind.
const isKind = (value: unknown, kind: 'boolean' | 'number'): boolean =>
    value === undefined || typeof value === kind;

type Optional = Pick<Listed, 'disk' | 'ephemeral' | 'kind' | 'title'>;

// invariant: an older engine says no system and a newer one may say another: either way the machine is listed.
function systemOf(value: unknown): Pick<Listed, 'system'> {
    const system = textOf(value, 'system');
    return system === 'linux' || system === 'macos' ? { system } : {};
}

// value: the optional fields of a machine that are present, and none of those that are not.
function optional(
    disk: unknown,
    ephemeral: unknown,
    kind: string | undefined,
    title: string | undefined,
): Optional {
    return {
        ...(typeof disk === 'number' ? { disk } : {}),
        ...(typeof ephemeral === 'boolean' ? { ephemeral } : {}),
        ...(kind === undefined ? {} : { kind }),
        ...(title === undefined ? {} : { title }),
    };
}

function listedOf(value: unknown): Listed | undefined {
    const [id, name, state, kind, title] = ['id', 'name', 'state', 'kind', 'title'].map((key) =>
        textOf(value, key),
    );
    if (!isObject(value) || id === undefined || name === undefined || state === undefined) {
        return undefined;
    }
    const { disk, ephemeral } = value;
    if (!isKind(disk, 'number') || !isKind(ephemeral, 'boolean')) {
        return undefined;
    }
    return {
        id,
        name,
        state,
        ...systemOf(value),
        ...optional(disk, ephemeral, kind, title),
    };
}

export function fleetOf(value: unknown): readonly Listed[] | undefined {
    return everyOf(isObject(value) ? value.machines : undefined, listedOf);
}

const number = (value: unknown): number | undefined =>
    typeof value === 'number' && Number.isFinite(value) ? value : undefined;

export function watchedOf(told: Told) {
    if (told.kind !== 'answer') {
        return {
            broke: unreadOf(told, 'machines'),
            refused: told.kind === 'failure' && told.failure.refused,
        };
    }
    const fleet = fleetOf(told.answer);
    return fleet === undefined ? { broke: SAID } : { fleet };
}

function reviewed(id: string | undefined, answer: Record<string, unknown>): Disk | undefined {
    const disk = answer.leftover;
    if (
        id === undefined ||
        id === '' ||
        answer.id !== id ||
        answer.state !== 'stopped' ||
        !isObject(disk)
    ) {
        return;
    }
    return diskOf(id, disk);
}

function diskOf(id: string, disk: Readonly<Record<string, unknown>>): Disk | undefined {
    const origin = textOf(disk, 'origin');
    const creation = textOf(disk, 'creation');
    const size = number(disk.disk);
    if (
        origin !== undefined &&
        origin.trim() !== '' &&
        creation !== undefined &&
        creation.startsWith(`${id}@`) &&
        size !== undefined &&
        Number.isSafeInteger(size) &&
        size > 0
    ) {
        return { origin, creation, disk: size };
    }
    return undefined;
}

// value: what changes the question of a deletion; any other word, or none, leaves the question as it is.
export function proofOf(answer: unknown): { readonly proof?: Proof } {
    const proof = textOf(answer, 'proof');
    return proof === 'other' || proof === 'unproved' ? { proof } : {};
}

export function shownOf(told: Told, id?: string): Shown | undefined {
    if (told.kind !== 'answer' || !isObject(told.answer)) {
        return undefined;
    }
    const [cpus, memory] = [number(told.answer.cpus), number(told.answer.memory)];
    const leftover = reviewed(id, told.answer);
    return {
        ...(leftover ? { leftover } : {}),
        ...proofOf(told.answer),
        ...(cpus === undefined ? {} : { cpus }),
        ...(memory === undefined ? {} : { memory }),
    };
}
