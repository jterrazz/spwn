import type {
    Device,
    Extension,
    JournalEntry,
    Levels,
    LibraryEntry,
    Life,
    Machine,
    MachineChecks,
    MachineMachinefile,
    Rules,
} from '../../../application/fleet/model.ts';
import type { Served } from '../../../application/fleet/read.ts';
import { UNSERVED } from '../../../application/fleet/read.ts';
import { checksOf, driftOf, extrasOf, fileOf } from './checks.ts';
import { FILES } from './files.ts';
import { EXTENSIONS } from './found.ts';
import { JOURNAL, RULES } from './history.ts';
import type { Raw, RawExtension } from './shapes.ts';
import { everyOne, hosts, instantOf, kids, nameOf } from './state.ts';
import type { Instants, Mutable } from './state.ts';

// value: how the fixture answers: `drawn`, every value of the demo; `unserved`, shaped as the engine answers, every
// value: field no engine call serves unserved; `calm`, the fleet when nothing is wrong (Command post `?calm=1`).
export type Variant = 'calm' | 'drawn' | 'real' | 'unserved';

const known = <T>(value: null | T | undefined, why = 'unmeasured'): Served<T> =>
    value ?? { unserved: why };

// value: each machine named that the fixture still holds, with its raw values.
const entriesOf = (state: Mutable, ids: readonly string[]): readonly (readonly [string, Raw])[] =>
    ids.flatMap((id) => {
        const raw = state.machines[id];
        return raw === undefined ? [] : [[id, raw] as const];
    });

// value: a field kept on the engine-shaped variant only when the engine serves it.
const shaped = <T>(variant: Variant, value: Served<T>): Served<T> =>
    variant === 'unserved' ? UNSERVED : value;

// value: free disk, as the demo reads it (data.js `diskFree`): the Mac mini's own, a reachable device's, a machine's.
function diskFree(state: Mutable, id: string, raw: Raw): Served<number> {
    if (raw.kind === 'host') {
        if (id === 'mac-mini') {
            return state.freed ? 181 : 140;
        }
        return raw.reach === 'ok' ? 325 : { unserved: 'its device is unreachable' };
    }
    return Math.round(raw.disk * 0.41);
}

// invariant: machines.watch tells a machine temporary when it is ephemeral and kept otherwise, and no other life.
function engineLife(raw: Raw): Life {
    return raw.life === 'temporary' ? 'temporary' : 'kept';
}

function machineOf(state: Mutable, variant: Variant, [id, raw]: readonly [string, Raw]): Machine {
    const f = <T>(value: Served<T>): Served<T> => shaped(variant, value);
    return {
        address: f(raw.addr),
        agent: f(known(raw.agent)),
        colour: f(known(raw.color)),
        cpu: f(raw.cpu),
        cpus: raw.cpus,
        device: raw.host ?? '',
        disk: raw.disk,
        diskFree: f(diskFree(state, id, raw)),
        id,
        ip: f(known(raw.ip)),
        life: variant === 'unserved' ? engineLife(raw) : known(raw.life),
        machinefile: f(raw.mf),
        memory: raw.mem,
        name: id,
        power: raw.vm ?? 'running',
        purpose: f(raw.purpose),
        system: f(raw.sys),
        up: f(known(raw.up, 'not running')),
        user: f(raw.user),
    };
}

export function devicesOf(state: Mutable, variant: Variant, at: Instants): readonly Device[] {
    return entriesOf(state, hosts(state)).map(([id, raw]) => {
        const local = raw.local === 1;
        const f = <T>(value: Served<T>): Served<T> => shaped(variant, value);
        return {
            address: f(raw.addr),
            cpu: f(raw.cpu),
            cpus: f(raw.cpus),
            disk: f(raw.disk),
            diskFree: f(diskFree(state, id, raw)),
            id,
            kept: f(known(raw.sysmem)),
            lastSeen: f(raw.reach === 'ok' ? { unserved: 'it answers' } : at.away),
            local,
            machinefile: f(raw.mf),
            machines:
                variant === 'unserved' && !local
                    ? UNSERVED
                    : entriesOf(state, kids(state, id)).map((kid) =>
                          machineOf(state, variant, kid),
                      ),
            memory: f(raw.mem),
            model: f(known(raw.model)),
            name: nameOf(state, id),
            purpose: f(raw.purpose),
            reach: variant === 'unserved' && !local ? UNSERVED : known(raw.reach),
            system: f(raw.sys),
            up: f(known(raw.up, 'unreachable')),
            user: f(raw.user),
            version: f(known(raw.ver)),
        };
    });
}

export function healthOf(
    state: Mutable,
    variant: Variant,
    at: Instants,
): Served<readonly MachineChecks[]> {
    if (variant === 'unserved') {
        return UNSERVED;
    }
    return entriesOf(state, everyOne(state)).map(([id, raw]) => ({
        checks: checksOf(state, at, id),
        device: raw.host ?? id,
        machine: id,
        machinefile: fileOf(raw.mf).n,
    }));
}

export function machinefileOf(
    state: Mutable,
    variant: Variant,
    at: Instants,
    id: string,
): MachineMachinefile {
    const raw = state.machines[id];
    if (raw === undefined) {
        return {
            checks: UNSERVED,
            drift: UNSERVED,
            extras: UNSERVED,
            file: UNSERVED,
            machine: id,
            matches: UNSERVED,
            source: UNSERVED,
        };
    }
    const { file } = fileOf(raw.mf);
    const checks = checksOf(state, at, id);
    const f = <T>(value: Served<T>): Served<T> => shaped(variant, value);
    return {
        checks: f(checks),
        drift: f(driftOf(state, at, id)),
        extras: f(extrasOf(state, id)),
        file,
        machine: id,
        matches: !checks.some((one) => one.state === 'fail'),
        source: file.startsWith('@') ? (file.split('/')[0] ?? 'project') : 'project',
    };
}

// value: an extension's value at one level, an override of the owner's first (data.js `lvlVal`).
function levelValue(state: Mutable, extension: RawExtension, level: string): string | undefined {
    const overrides = state.extOverrides[extension.id] ?? {};
    if (level in overrides) {
        return overrides[level];
    }
    if (level === 'all') {
        return extension.all;
    }
    return level.startsWith('host:') ? extension.hosts?.[level.slice(5)] : extension.here?.[level];
}

function levelsOf(state: Mutable, extension: RawExtension): Levels {
    const ids = Object.keys(state.machines);
    const pick = (prefix: string): Record<string, string> =>
        Object.fromEntries(
            ids.flatMap((id) => {
                const value = levelValue(state, extension, `${prefix}${id}`);
                return value === undefined || value === '' ? [] : [[id, value]];
            }),
        );
    const all = levelValue(state, extension, 'all');
    return {
        ...(all === undefined || all === '' ? {} : { all }),
        devices: pick('host:'),
        machines: pick(''),
    };
}

const listed = (names: readonly string[]): string =>
    names.length < 2
        ? names.join('')
        : `${names.slice(0, -1).join(', ')} and ${names.at(-1) ?? ''}`;

// value: where an extension is set, in one line: "On every machine; web-server has its own".
function setWhere(state: Mutable, extension: RawExtension): string {
    const levels = levelsOf(state, extension);
    const own = [
        ...hosts(state).filter((host) => levels.devices[host] !== undefined),
        ...Object.keys(levels.machines),
    ].map((id) => nameOf(state, id));
    if (levels.all === undefined) {
        return own.length > 0 ? `Only on ${listed(own)}` : 'Not set';
    }
    const everywhere = extension.hostOnly === 1 ? 'On every device' : 'On every machine';
    return own.length === 0
        ? everywhere
        : `${everywhere}; ${listed(own)} ${own.length > 1 ? 'have their own' : 'has its own'}`;
}

export function extensionsOf(state: Mutable, variant: Variant): readonly Extension[] {
    return EXTENSIONS.map((one) => ({
        deviceOnly: shaped(variant, one.hostOnly === 1),
        icon: one.ic,
        id: one.id,
        levels: shaped(variant, levelsOf(state, one)),
        name: one.name,
        summary: setWhere(state, one),
        tab: one.tab !== undefined,
    }));
}

export function libraryOf(variant: Variant): readonly LibraryEntry[] {
    const f = <T>(value: Served<T>): Served<T> => shaped(variant, value);
    return FILES.map((one) => ({
        accounts: f(one.acc),
        disk: f(one.disk),
        file: f(one.file),
        folders: f(one.dirs),
        guardrails: f(one.guard),
        icon: f(one.ic),
        id: one.id,
        kind: 'machinefile',
        licence: f(one.lic),
        life: f(one.life ?? 'kept'),
        memory: f(one.mem),
        name: one.n,
        programs: f(one.progs),
        proof: f(one.launch === 1 ? 'proven' : one.ship === 1 ? 'preview' : 'yours'),
        sentence: one.d,
        shipped: f(one.ship === 1),
        source: one.file.startsWith('@spwn/') ? 'spwn' : 'yours',
        system: f(one.sys),
        tags: f(one.tags),
        work: f(one.work ?? []),
    }));
}

export function rulesOf(state: Mutable, variant: Variant, at: Instants): Served<Rules> {
    if (variant === 'unserved') {
        return UNSERVED;
    }
    return {
        rules: RULES.map((one, index) => ({
            kind: one.k,
            last:
                one.last === null
                    ? undefined
                    : {
                          at: instantOf(one.last.t, at),
                          count: one.last.n,
                          ...(one.last.retried === undefined ? {} : { retried: one.last.retried }),
                      },
            on: state.rules[index] ?? false,
            sentence: one.s,
        })),
        upkeep: state.upkeep,
    };
}

export function journalOf(variant: Variant, at: Instants): Served<readonly JournalEntry[]> {
    if (variant === 'unserved') {
        return UNSERVED;
    }
    return JOURNAL.map((one) => ({
        at: instantOf(one.t, at),
        duration: one.d,
        night: one.night === 1,
        what: one.what,
        where: one.where,
        who: one.who,
        ...(one.rule === undefined ? {} : { rule: one.rule }),
        ...(one.res === undefined ? {} : { result: one.res }),
    }));
}
