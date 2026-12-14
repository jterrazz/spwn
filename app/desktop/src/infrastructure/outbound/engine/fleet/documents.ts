import { verbOf } from '../../../../application/fleet/commands.ts';
import type {
    Band,
    Extension,
    LibraryEntry,
    MachineMachinefile,
    Need,
    Operation,
    Permission,
} from '../../../../application/fleet/model.ts';
import { UNSERVED } from '../../../../application/fleet/read.ts';
import type { Operation as Told } from '../../../../application/operations/state.ts';
import { everyOf, isObject, textOf } from './asked.ts';

// invariant: a need's tone is `bad` for what stops a part of the work now and `warn` for the rest, and never another
// word (core/engine/findings/contract/findings.ts, `Need`): bad is the now band, warn is soon. No engine tone says
// "can wait", so the engine never fills that band.
const BANDS: Readonly<Record<string, Band>> = { bad: 'now', warn: 'will' };

function argumentsOf(value: unknown): Readonly<Record<string, string>> | undefined {
    if (!isObject(value)) {
        return undefined;
    }
    const entries = Object.entries(value);
    return entries.every(([, one]) => typeof one === 'string')
        ? Object.fromEntries(
              entries.filter((one): one is [string, string] => typeof one[1] === 'string'),
          )
        : undefined;
}

// value: how a need is resolved: the act its fix calls, or the place its repair names; none when it has a fix this
// value: desktop cannot read.
function resolutionOf(fix: unknown, repair: string): Need['resolution'] | undefined {
    if (fix === undefined) {
        return { kind: 'place', where: repair };
    }
    const call = textOf(fix, 'call');
    const inputs = isObject(fix) ? argumentsOf(fix.arguments) : undefined;
    if (call === undefined || inputs === undefined) {
        return undefined;
    }
    return {
        call: { inputs, name: call },
        kind: 'act',
        verb: verbOf({ inputs, name: call }) ?? UNSERVED,
    };
}

// value: one need of needs.list, or none when it cannot be read; a cleared one is read as cleared.
function needOf(value: unknown): 'cleared' | Need | undefined {
    const [id, machine, says, repair, tone] = ['id', 'machine', 'says', 'repair', 'tone'].map(
        (key) => textOf(value, key),
    );
    const band = BANDS[tone ?? ''];
    const known =
        id !== undefined && machine !== undefined && says !== undefined && repair !== undefined;
    if (!isObject(value) || !known || band === undefined) {
        return undefined;
    }
    if (value.cleared === true) {
        return 'cleared';
    }
    const resolution = resolutionOf(value.fix, repair);
    if (resolution === undefined) {
        return undefined;
    }
    return {
        band,
        id,
        ...(machine === '' ? {} : { machine }),
        resolution,
        sentence: repair,
        text: says,
        ...(value.unread === true ? { unread: true as const } : {}),
    };
}

export function needsOf(answer: unknown): readonly Need[] | undefined {
    const listed = everyOf(isObject(answer) ? answer.needs : undefined, needOf);
    return listed?.filter((one): one is Need => one !== 'cleared');
}

// value: the Library's tree as library.list answers it (primitives/library/contract/documents.ts, `Tree`): each file
// value: of each kind of each source an entry, by its name and its sentence; the rest no engine call serves.
export function libraryOf(answer: unknown): readonly LibraryEntry[] | undefined {
    const sources = everyOf(isObject(answer) ? answer.sources : undefined, (source) => {
        const name = textOf(source, 'source');
        const kinds = everyOf(isObject(source) ? source.kinds : undefined, (kind) => {
            const word = textOf(kind, 'kind');
            const files = everyOf(isObject(kind) ? kind.files : undefined, (file) => {
                const [id, summary] = [textOf(file, 'name'), textOf(file, 'summary')];
                return id === undefined ||
                    summary === undefined ||
                    name === undefined ||
                    word === undefined
                    ? undefined
                    : entryOf(id, summary, name, word);
            });
            return word === undefined ? undefined : files;
        });
        return name === undefined ? undefined : kinds?.flat();
    });
    return sources?.flat();
}

function entryOf(id: string, sentence: string, source: string, kind: string): LibraryEntry {
    return {
        accounts: UNSERVED,
        disk: UNSERVED,
        file: id,
        folders: UNSERVED,
        guardrails: UNSERVED,
        icon: UNSERVED,
        id,
        kind,
        licence: UNSERVED,
        life: UNSERVED,
        memory: UNSERVED,
        name: id,
        programs: UNSERVED,
        proof: UNSERVED,
        sentence,
        shipped: UNSERVED,
        source,
        system: UNSERVED,
        tags: UNSERVED,
        work: UNSERVED,
    };
}

// value: the Machinefile a machine follows, as machinefile.list answers it (`Listing`): its first file, its source and
// value: whether the machine matches it; its checks per setting are no engine call's yet.
export function machinefileOf(machine: string, answer: unknown): MachineMachinefile | undefined {
    const files = everyOf(isObject(answer) ? answer.files : undefined, (one) => {
        const [file, source, refused] = [
            textOf(one, 'file'),
            textOf(one, 'source'),
            textOf(one, 'refused'),
        ];
        const matches = isObject(one) ? one.matches : undefined;
        return file === undefined || source === undefined || typeof matches !== 'boolean'
            ? undefined
            : { file, matches, refused, source };
    });
    if (files === undefined) {
        return undefined;
    }
    const [first] = files;
    return {
        checks: UNSERVED,
        drift: UNSERVED,
        extras: UNSERVED,
        file: first?.file ?? { unserved: 'it follows no Machinefile' },
        machine,
        matches: first?.matches ?? UNSERVED,
        ...(first?.refused === undefined ? {} : { refused: first.refused }),
        source: first?.source ?? UNSERVED,
    };
}

// value: the extensions of this build as extensions.list answers them (`Build`): each by its name, its summary and its
// value: first page's title and icon; its levels and whether it is of devices alone are no engine call's yet.
export function extensionsOf(answer: unknown): readonly Extension[] | undefined {
    return everyOf(isObject(answer) ? answer.extensions : undefined, (one) => {
        const [id, summary] = [textOf(one, 'name'), textOf(one, 'summary')];
        const pages = isObject(one) && Array.isArray(one.pages) ? one.pages : undefined;
        if (id === undefined || summary === undefined || pages === undefined) {
            return;
        }
        const page: unknown = pages[0];
        return {
            deviceOnly: UNSERVED,
            icon: textOf(page, 'icon') ?? 'cube',
            id,
            levels: UNSERVED,
            name: textOf(page, 'title') ?? `${id.charAt(0).toUpperCase()}${id.slice(1)}`,
            summary,
            tab: pages.length > 0,
        };
    });
}

// value: the macOS permissions as permissions.list answers them (`Permissions`).
export function permissionsOf(answer: unknown): readonly Permission[] | undefined {
    return everyOf(isObject(answer) ? answer.permissions : undefined, (one) => {
        const [name, reason, state] = [
            textOf(one, 'name'),
            textOf(one, 'reason'),
            textOf(one, 'state'),
        ];
        const required = isObject(one) ? one.required : undefined;
        return name === undefined ||
            reason === undefined ||
            state === undefined ||
            typeof required !== 'boolean'
            ? undefined
            : { name, reason, required, state };
    });
}

// value: an operation of the engine's feed, as the new window reads it: the step it is on is the first that runs, or
// value: the count of those done; the engine says no usual length of a step, nor when the step started.
export function operationOf(told: Told): Operation {
    const running = told.steps.findIndex((one) => one.state === 'running');
    return {
        cancellable: told.cancellable,
        id: told.id,
        label: told.label,
        spawn: told.call === 'machines.create',
        started: told.started,
        step: running === -1 ? told.steps.filter((one) => one.state === 'done').length : running,
        stepStarted: UNSERVED,
        steps: told.steps.map((one) => ({ name: one.name, usual: UNSERVED })),
        target: told.target.name,
        ...(told.ended === undefined ? {} : { ended: told.ended }),
        ...(told.said === undefined ? {} : { said: told.said }),
    };
}
