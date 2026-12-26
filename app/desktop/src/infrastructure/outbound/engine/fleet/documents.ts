import { verbOf } from '../../../../application/fleet/commands.ts';
import type {
    Call,
    Extension,
    LibraryEntry,
    MachineMachinefile,
    Need,
    Operation,
    Permission,
    Plan,
} from '../../../../application/fleet/model.ts';
import { UNSERVED } from '../../../../application/fleet/read.ts';
import { stepSaid, underwayOf } from '../../../../application/fleet/underway.ts';
import type { Operation as Told } from '../../../../application/operations/state.ts';
import { everyOf, isObject, textOf } from './asked.ts';

// invariant: a need's tone is `bad` for what stops a part of the work now and `warn` for the rest, and never another
// word (core/engine/findings/contract/findings.ts, `Need`); both need the owner.
const TONES = new Set(['bad', 'warn']);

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

// value: the inputs the window's words read for an act a need carries, from the machine the need is about and the
// value: arguments of its fix; an act this table does not name keeps the engine's arguments.
const WINDOWED: Readonly<
    Record<string, (machine: string, held: Readonly<Record<string, string>>) => Call['inputs']>
> = {
    'accounts.sign-in': (machine, held) => ({ account: held.service ?? '', on: machine }),
    'machinefile.apply': (machine) => ({ machines: [machine] }),
    'machines.restart': (machine) => ({ name: machine }),
    'machines.start': (machine) => ({ name: machine }),
    'storage.free': (machine) => ({ device: machine }),
};

// invariant: a need this Mac read is met by its own id: the act it carries is said in the window's words, and asked
// as `needs.fix` of that id, so the engine runs the call the need holds and never one the window wrote. A need read on
// another device carries no fix (core/engine/findings/contract/findings.ts, `Need`), and is a place, never an act.
function resolutionOf(
    fix: unknown,
    need: { readonly id: string; readonly machine: string; readonly repair: string },
): Need['resolution'] | undefined {
    if (fix === undefined) {
        return { kind: 'place', where: need.repair };
    }
    const name = textOf(fix, 'call');
    const held = isObject(fix) ? argumentsOf(fix.arguments) : undefined;
    if (name === undefined || held === undefined) {
        return undefined;
    }
    const inputs = Object.hasOwn(WINDOWED, name)
        ? (WINDOWED[name]?.(need.machine, held) ?? held)
        : held;
    const call: Call = { inputs: { ...inputs, need: need.id }, name };
    return { call, kind: 'act', verb: verbOf(call) ?? UNSERVED };
}

const foundOverloaded = (need: Readonly<Record<string, unknown>>) =>
    need.check === 'overloaded' && need.unread !== true ? { overloaded: true as const } : {};

// value: one need of needs.list, or none when it cannot be read; a cleared one is read as cleared.
function needOf(value: unknown): 'cleared' | Need | undefined {
    const [id, machine, says, repair, tone] = ['id', 'machine', 'says', 'repair', 'tone'].map(
        (key) => textOf(value, key),
    );
    const known =
        id !== undefined && machine !== undefined && says !== undefined && repair !== undefined;
    if (!isObject(value) || !known || !TONES.has(tone ?? '')) {
        return undefined;
    }
    if (value.cleared === true) {
        return 'cleared';
    }
    const resolution = resolutionOf(value.fix, { id, machine, repair });
    if (resolution === undefined) {
        return undefined;
    }
    return {
        id,
        ...(machine === '' ? {} : { machine }),
        ...foundOverloaded(value),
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
// value: of each kind of each source an entry. A job may leave its metadata out.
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
                    : entryOf({ id, sentence: summary, source: name, kind: word }, file);
            });
            return word === undefined ? undefined : files;
        });
        return name === undefined ? undefined : kinds?.flat();
    });
    return sources?.flat();
}

function tagsOf(details: unknown) {
    const sector = textOf(details, 'sector');
    const tags = everyOf(isObject(details) ? details.tags : undefined, (tag) =>
        typeof tag === 'string' ? tag : undefined,
    );
    return sector === undefined ? (tags ?? UNSERVED) : [...new Set([sector, ...(tags ?? [])])];
}
function jobFacts(job: unknown) {
    const details = isObject(job) ? job : undefined;
    const accounts =
        details && isObject(details.accounts)
            ? Object.keys(details.accounts).map((name) => [name, name] as const)
            : UNSERVED;
    const proof = details?.proof;
    const system = details?.system;
    return {
        accounts,
        icon: textOf(details, 'icon') ?? UNSERVED,
        proof: proof === 'proven' || proof === 'preview' ? proof : UNSERVED,
        system: system === 'macos' || system === 'linux' ? system : UNSERVED,
        tags: tagsOf(details),
    } as const;
}

// value: the names of the checks a plugin ships, as an engine that names them serves them; one that is no text is left out.
function checksOf(file: unknown): Pick<LibraryEntry, 'checks'> {
    const given = isObject(file) && isObject(file.checks) ? Object.entries(file.checks) : [];
    const named = given.filter((one): one is [string, string] => typeof one[1] === 'string');
    return named.length === 0 ? {} : { checks: Object.fromEntries(named) };
}

function entryOf(
    { id, sentence, source, kind }: Pick<LibraryEntry, 'id' | 'kind' | 'sentence' | 'source'>,
    file: unknown,
): LibraryEntry {
    const title = textOf(file, 'title')?.trim();
    return {
        ...(title !== undefined && title !== '' ? { title } : {}),
        ...checksOf(file),
        ...jobFacts(kind === 'machinefile' && source === 'spwn' ? file : undefined),
        disk: UNSERVED,
        file: id,
        folders: UNSERVED,
        id,
        kind,
        life: UNSERVED,
        memory: UNSERVED,
        name: id,
        programs: UNSERVED,
        sentence,
        shipped: UNSERVED,
        source,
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
        ...(first === undefined ? { follows: false } : {}),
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
// value: the count of those done; the engine says no usual length of a step, nor when the step started. It is said in
// value: the words of the window, never the engine's label, which may be the name of its call. One that waits at a page
// value: says the page, never its code: only the window that asked draws it.
export function operationOf(told: Told): Operation {
    const running = told.steps.findIndex((one) => one.state === 'running');
    const page = told.steps[running]?.shown?.address;
    return {
        cancellable: told.cancellable,
        id: told.id,
        label: underwayOf(told.call, told.target.name),
        spawn: told.call === 'machines.create',
        state: told.state,
        started: told.started,
        step: running === -1 ? told.steps.filter((one) => one.state === 'done').length : running,
        stepStarted: UNSERVED,
        steps: told.steps.map((one) => ({ name: stepSaid(one.name), usual: UNSERVED })),
        target: told.target.name,
        ...(told.ended === undefined ? {} : { ended: told.ended }),
        ...(told.said === undefined ? {} : { said: told.said }),
        ...(page === undefined ? {} : { shown: { address: page } }),
    };
}

// value: the plan machinefile.plan answers (core/machine/machinefile/contract/documents.ts, `Plan`): the digest that
// value: names it and each step in the engine's words, in its order; none when a step or the digest cannot be read.
export function planOf(answer: unknown): Plan | undefined {
    const digest = textOf(answer, 'digest');
    const steps = everyOf(isObject(answer) ? answer.steps : undefined, (step) =>
        textOf(step, 'does'),
    );
    return digest === undefined || digest === '' || steps === undefined
        ? undefined
        : {
              digest,
              steps,
              keys: [
                  ...new Set(
                      everyOf(isObject(answer) ? answer.steps : undefined, (step) =>
                          textOf(step, 'key'),
                      ),
                  ),
              ],
          };
}
