import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import {
    adminStep,
    badValue,
    damaged,
    deletedBlock,
    noHome,
    notApplied,
    notHere,
    notSet,
    ownersBlock,
    storeFailed,
    unknownSetting,
} from '../../contract/errors.ts';
import type { Born } from './gateway/contract.ts';
import type { Settings } from './settings.ts';

export type Choices = {
    readonly get: (context: Context, key: string) => Promise<string | undefined>;
    readonly keep: (context: Context, key: string, value: string | undefined) => Promise<void>;
};

export type Ports = {
    readonly choices: Choices;
    readonly born: Born;
    readonly settings: Settings;
};
// value: what a look at a choice asks, which changes nothing.
export type Looks = Omit<Ports, 'settings'> & { readonly settings: Pick<Settings, 'kept'> };
type Value = string | undefined;
type Place = { readonly machine: string; readonly name: string };
type Intent = readonly [
    previous: null | string,
    next: null | string,
    wasInherited: boolean,
    inherit: boolean,
];

function valid(data: unknown): data is Intent {
    if (!Array.isArray(data) || data.length !== 4) {
        return false;
    }
    return (
        data.slice(0, 2).every((value) => value === null || typeof value === 'string') &&
        data.slice(2).every((value) => typeof value === 'boolean')
    );
}

// invariant: the target wins an equal-value tie. A deliberate override can change ownership without changing bytes.
// An unrelated value found at recovery belongs to the owner, so no interrupted fan-out takes it back.
function recovered(raw: string, current: Value): Value {
    let intent: unknown;
    try {
        intent = JSON.parse(raw);
    } catch {
        throw storeFailed.of('setting intent');
    }
    if (!valid(intent)) {
        throw storeFailed.of('setting intent');
    }
    const [previous, next, wasInherited, inherit] = intent;
    if ((current ?? null) === next) {
        return inherit ? current : undefined;
    }
    return wasInherited && (current ?? null) === previous ? current : undefined;
}

// invariant: these refusals precede the value commit. A store failure or interruption leaves the outcome unknown.
function refusedBeforeCommit(error: unknown): boolean {
    const mode = held(error)?.mode;
    return (
        mode !== undefined &&
        [
            adminStep,
            badValue,
            damaged,
            deletedBlock,
            noHome,
            notApplied,
            notHere,
            notSet,
            ownersBlock,
            unknownSetting,
        ].includes(mode)
    );
}

export async function inspect(ports: Looks, context: Context, place: Place) {
    const { name, machine } = place;
    const { born, settings, choices } = ports;
    const key = `${name}/${await born(context, machine)}`;
    const intent = `intent:${key}`;
    const marker = await choices.get(context, key);
    const raw = await choices.get(context, intent);
    const [last, exists] = await settings.kept(machine, name);
    const current = exists ? last : undefined;
    const applied = raw === undefined ? marker : recovered(raw, current);
    const local = current === applied ? undefined : current;
    const finish = async (value: Value): Promise<void> => {
        await choices.keep(context, key, value);
        await choices.keep(context, intent, undefined);
    };
    const repair = async (): Promise<void> => {
        if (raw !== undefined) {
            await finish(applied);
        }
    };
    const write = async <T>(next: Value, inherit: boolean, run: () => Promise<T>): Promise<T> => {
        await repair();
        const pending: Intent = [
            current ?? null,
            next ?? null,
            current !== undefined && current === applied,
            inherit,
        ];
        await choices.keep(context, intent, JSON.stringify(pending));
        let result: T;
        try {
            result = await run();
        } catch (error) {
            if (refusedBeforeCommit(error)) {
                await choices.keep(context, intent, undefined);
            }
            throw error;
        }
        await finish(inherit ? next : undefined);
        return result;
    };
    return {
        identity: [key, marker, raw, current, local, applied],
        current,
        local,
        applied,
        interrupted: raw !== undefined,
        repair,
        reviewed: { held: exists, last },
        write,
    };
}

export async function tracked(ports: Looks, context: Context, place: Place): Promise<boolean> {
    const key = `${place.name}/${await ports.born(context, place.machine)}`;
    return (
        (await ports.choices.get(context, key)) !== undefined ||
        (await ports.choices.get(context, `intent:${key}`)) !== undefined
    );
}
