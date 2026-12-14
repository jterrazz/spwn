import type { Heard, Told } from '../watched.ts';
import { everyOf, isObject, textOf } from './asked.ts';

// value: one machine of a Fleet document (core/machine/machine/contract/documents.ts, `Machine`).
export type Listed = {
    readonly disk?: number;
    readonly ephemeral?: boolean;
    readonly id: string;
    readonly kind?: string;
    readonly name: string;
    readonly state: string;
    readonly title?: string;
};

// value: what machines.show adds to a machine (`Detail`): its processors and its memory in megabytes.
export type Shown = { readonly cpus?: number; readonly memory?: number };

// value: the kind the engine gives the Mac it runs on, which the window draws as this device.
export const THIS_DEVICE = 'this-mac';

const SAID = 'the engine answered machines this desktop cannot read';

// value: an optional field is absent or of its kind.
const isKind = (value: unknown, kind: 'boolean' | 'number'): boolean =>
    value === undefined || typeof value === kind;

type Optional = Pick<Listed, 'disk' | 'ephemeral' | 'kind' | 'title'>;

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
    return { id, name, state, ...optional(disk, ephemeral, kind, title) };
}

export function fleetOf(value: unknown): readonly Listed[] | undefined {
    return everyOf(isObject(value) ? value.machines : undefined, listedOf);
}

const number = (value: unknown): number | undefined =>
    typeof value === 'number' && Number.isFinite(value) ? value : undefined;

// value: a line of a watch: the document it tells, the engine broke (with why), or nothing to read.
export function watchedOf(
    heard: Heard,
): undefined | { readonly broke: string } | { readonly fleet: readonly Listed[] } {
    if (heard.kind === 'absent') {
        return { broke: 'no engine answers' };
    }
    if (heard.kind !== 'line') {
        return {
            broke:
                heard.kind === 'lost' ? heard.said : 'the engine ended the call before it answered',
        };
    }
    try {
        const value: unknown = JSON.parse(heard.line);
        if (!isObject(value)) {
            return { broke: SAID };
        }
        const { failure } = value;
        if (failure !== undefined) {
            return { broke: textOf(failure, 'when') ?? SAID };
        }
        const document = value.each ?? value.answer;
        if (document === undefined) {
            return undefined;
        }
        const fleet = fleetOf(document);
        return fleet === undefined ? { broke: SAID } : { fleet };
    } catch {
        return { broke: SAID };
    }
}

export function shownOf(told: Told): Shown | undefined {
    if (told.kind !== 'answer' || !isObject(told.answer)) {
        return undefined;
    }
    const [cpus, memory] = [number(told.answer.cpus), number(told.answer.memory)];
    return { ...(cpus === undefined ? {} : { cpus }), ...(memory === undefined ? {} : { memory }) };
}
