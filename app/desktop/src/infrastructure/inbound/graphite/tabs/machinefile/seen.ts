import { resolveLevel } from '../../../../../application/fleet/levels.ts';
import type { Resolved } from '../../../../../application/fleet/levels.ts';
import type {
    Call,
    Check,
    Device,
    Drift,
    Extension,
    Extra,
    LibraryEntry,
    MachineMachinefile,
    Need,
} from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import type { Read } from '../../../../../application/fleet/read.ts';
import { stampOf } from '../../../../../application/fleet/rules.ts';
import { day, hm, plural } from '../../../../../application/fleet/said.ts';
import { ago, lastChecked, stamp } from './said.ts';
import { declaredAt, yamlOf } from './yaml.ts';

// value: where a setting's value comes from, drawn as a glyph: its Machinefile (file), a level above (stack), or a
// value: value changed here (pen); its words are its tooltip and its accessible name.
export type Origin = {
    readonly extension?: string;
    readonly glyph: 'file' | 'pen' | 'stack';
    readonly label: string;
};

// value: the verb of a setting: an act asked through the confirmation, the place the owner fixes it himself, the
// value: Apply or Keep choice of a program that differs, or the sheet that edits an extension's value here.
export type Verb =
    | { readonly call: Call; readonly hover: boolean; readonly kind: 'act'; readonly label: string }
    | { readonly extension: string; readonly kind: 'edit'; readonly label: string; readonly level: string }
    | { readonly kind: 'pick'; readonly name: string }
    | { readonly kind: 'place'; readonly route?: string; readonly where: string };

export type Value =
    | { readonly have: string; readonly kind: 'diff'; readonly want: string }
    | { readonly kind: 'plain'; readonly text: string };

// value: what a setting's check says beside it: passed (its word and stamp in the tooltip), checking, can't check,
// value: or failed with what it read.
export type Said =
    | { readonly kind: 'checking' }
    | { readonly kind: 'fail'; readonly read?: string }
    | { readonly kind: 'pass'; readonly title: string }
    | { readonly kind: 'unread'; readonly said: string };

export type Detail = {
    readonly again: Call;
    readonly againOff: boolean;
    readonly declared: string;
    readonly expected: string;
    readonly how: string;
    readonly read: string;
    readonly verb?: Verb;
    readonly when: string;
};

export type Setting = {
    readonly check: Said;
    readonly detail: Detail;
    readonly id: string;
    readonly key: string;
    readonly name: string;
    readonly origin: Origin;
    readonly value: Value;
    readonly verb?: Verb;
};

export type Area = {
    readonly chosen?: string;
    readonly extras: readonly Extra[];
    readonly folded: readonly Setting[];
    readonly open: readonly Setting[];
    readonly title: string;
};

// value: the ring line: the ring with the passing checks of those read, or a ring-less dot when none could be read;
// value: the engine's sentence when the read failed; "Checking…" until machinefile.list answers.
export type Line =
    | { readonly kind: 'checking' }
    | { readonly kind: 'off'; readonly said: string }
    | { readonly kind: 'refused'; readonly said: string }
    | {
          readonly at: string;
          readonly failing: boolean;
          readonly iso: string;
          readonly kind: 'ring';
          readonly pass: number;
          readonly title: string;
          readonly total: number;
      }
    | { readonly kind: 'unmeasured'; readonly said?: string };

export type Seen = {
    readonly areas: readonly Area[];
    readonly change: boolean;
    readonly checkNow: { readonly label: string; readonly off: boolean };
    readonly kept?: string;
    readonly library?: string;
    readonly line: Line;
    readonly machine: string;
    readonly technical?: readonly string[];
};

// value: what the tab is formed from: the machine, the Machinefile read once per open, and the fleet's reads it joins.
export type Joined = {
    readonly chosen: Readonly<Record<string, boolean>>;
    readonly devices: readonly Device[];
    readonly extensions: readonly Extension[];
    readonly library: readonly LibraryEntry[];
    readonly machine: string;
    readonly machinefile: Read<MachineMachinefile>;
    readonly needs: readonly Need[];
    readonly now: number;
};

type Placed = { readonly device: Device; readonly isDevice: boolean; readonly machinefile?: string };

function placedOf(devices: readonly Device[], machine: string): Placed | undefined {
    for (const device of devices) {
        if (device.id === machine) {
            return { device, isDevice: true, machinefile: servedOf(device.machinefile) };
        }
        const found = (servedOf(device.machines) ?? []).find((one) => one.id === machine);
        if (found !== undefined) {
            return { device, isDevice: false, machinefile: servedOf(found.machinefile) };
        }
    }
    return undefined;
}

type Row = Check & {
    readonly extension?: { readonly id: string; readonly resolved: Resolved };
    readonly value: string;
};

function joined(check: Check, extensions: readonly Extension[], place: Placed, machine: string): Row {
    const extension = extensions.find((one) => one.id === check.id);
    const levels = extension === undefined ? undefined : servedOf(extension.levels);
    const resolved =
        extension === undefined || levels === undefined
            ? undefined
            : resolveLevel(
                  levels,
                  { device: place.device.id, id: machine, isDevice: place.isDevice },
                  servedOf(extension.deviceOnly) ?? false,
              );
    if (extension === undefined || resolved === undefined) {
        return { ...check, value: check.want };
    }
    return {
        ...check,
        extension: { id: extension.id, resolved },
        have: check.state === 'fail' ? check.have : resolved.value,
        value: resolved.value,
        want: resolved.value,
    };
}

const capital = (said: string): string => `${said.charAt(0).toUpperCase()}${said.slice(1)}`;

function originOf(row: Row, place: Placed): Origin {
    const resolved = row.extension?.resolved;
    if (row.extension === undefined || resolved === undefined) {
        return { glyph: 'file', label: 'From its Machinefile' };
    }
    const label =
        resolved.from === 'all'
            ? 'From All machines'
            : resolved.from === 'device'
              ? `From ${place.device.name}`
              : 'Changed here';
    return { extension: row.extension.id, glyph: resolved.from === 'here' ? 'pen' : 'stack', label };
}

const levelFor = (level: string): string => level.replace(/^device:/u, '');

// invariant: a value changed here offers to fall back to the nearest level above that holds one, or to be removed when
// none does; any other offers to be changed for this machine (a device's own level for an extension of devices).
function extensionVerb(row: Row, place: Placed, machine: string): Verb | undefined {
    const { extension } = row;
    if (extension === undefined) {
        return undefined;
    }
    const { resolved } = extension;
    if (resolved.from === 'here') {
        const above = resolved.chain
            .slice(0, resolved.winner)
            .findLastIndex((one) => one.value !== undefined && one.value !== '');
        const label =
            above < 0
                ? 'Remove this value…'
                : above === 0
                  ? "Use All machines' value"
                  : `Use ${place.device.name}'s value`;
        return {
            call: {
                inputs: { for: levelFor(resolved.level), name: extension.id },
                name: 'settings.unset',
            },
            hover: true,
            kind: 'act',
            label,
        };
    }
    return {
        extension: extension.id,
        kind: 'edit',
        label: 'Change for this machine…',
        level: place.isDevice ? `device:${machine}` : machine,
    };
}

function freeOf(needs: readonly Need[], device: string): Call {
    const met = needs.find(
        (one) =>
            one.machine === device &&
            one.resolution.kind === 'act' &&
            one.resolution.call.name === 'storage.free',
    )?.resolution;
    return met?.kind === 'act'
        ? met.call
        : { inputs: { device, leftovers: 'yes' }, name: 'storage.free' };
}

// value: how a failing setting is met: the place to fix it, or the verb Spwn runs (demo v9, p-machine.js `resVerb`).
function fixOf(row: Row, joinedIn: Joined): Verb {
    const { machine, needs } = joinedIn;
    if ('where' in row.fix) {
        return {
            kind: 'place',
            where: row.fix.where,
            ...(row.fix.tab === undefined ? {} : { route: `machine/${machine}/${row.fix.tab}` }),
        };
    }
    const act = (label: string, call: Call): Verb => ({ call, hover: false, kind: 'act', label });
    switch (row.fix.verb) {
        case 'Free space': {
            return act('Free space…', freeOf(needs, machine));
        }
        case 'Rebuild': {
            return act('Rebuild…', { inputs: { name: machine }, name: 'machines.rebuild' });
        }
        case 'Sign in': {
            const account = row.id.replace(/^acct:/u, '');
            return act('Sign in…', { inputs: { account, on: machine }, name: 'accounts.sign-in' });
        }
        default: {
            return act('Apply…', { inputs: { machines: [machine] }, name: 'machinefile.apply' });
        }
    }
}

function rowVerb(row: Row, place: Placed, joinedIn: Joined): Verb | undefined {
    if (row.extension !== undefined) {
        return extensionVerb(row, place, joinedIn.machine);
    }
    if (row.state !== 'fail') {
        return undefined;
    }
    return row.area === 'Programs' ? { kind: 'pick', name: row.name } : fixOf(row, joinedIn);
}

function saidOf(row: Row, now: number): Said {
    switch (row.state) {
        case 'checking': {
            return { kind: 'checking' };
        }
        case 'fail': {
            return row.area === 'Programs' ? { kind: 'fail' } : { kind: 'fail', read: row.have };
        }
        case 'pass': {
            return { kind: 'pass', title: `Passed · checked ${stamp(row.at, now)}` };
        }
        default: {
            return { kind: 'unread', said: `Can't check · ${lastChecked(row.at, now)}` };
        }
    }
}

function valueOf(row: Row, drift: readonly Drift[]): Value {
    if (row.state === 'fail' && row.area === 'Programs') {
        const program = drift.find((one) => one.name === row.name);
        return { have: program?.have ?? row.have, kind: 'diff', want: program?.want ?? row.want };
    }
    return { kind: 'plain', text: row.value };
}

type Formed = {
    readonly drift: readonly Drift[];
    readonly entry?: LibraryEntry;
    readonly joinedIn: Joined;
    readonly lines?: readonly string[];
    readonly place: Placed;
};

function settingOf(row: Row, formed: Formed): Setting {
    const { drift, entry, joinedIn, lines, place } = formed;
    const { machine, now } = joinedIn;
    const verb = rowVerb(row, place, joinedIn);
    const unread = row.state === 'unread';
    const detailVerb =
        row.extension !== undefined || (row.state === 'fail' && row.area !== 'Programs')
            ? verb
            : undefined;
    return {
        check: saidOf(row, now),
        detail: {
            again: { inputs: { machine, only: row.id }, name: 'checks.run' },
            againOff: unread,
            declared: declaredAt(entry, lines, row) ?? '—',
            expected: row.want,
            how: row.check,
            read: unread ? '—' : row.have,
            ...(detailVerb === undefined ? {} : { verb: detailVerb }),
            when: unread ? lastChecked(row.at, now) : stamp(row.at, now),
        },
        id: row.id,
        key: `${machine}:${row.extension?.id ?? row.id}`,
        name: row.name,
        origin: originOf(row, place),
        value: valueOf(row, drift),
        ...(verb === undefined ? {} : { verb }),
    };
}

// invariant: a passing setting of the Machinefile alone folds into its area's "N pass"; a failing, checking or unread
// one, and every one an extension sets, stays open, in the Machinefile's order.
function areasOf(rows: readonly Row[], extras: readonly Extra[], formed: Formed): readonly Area[] {
    const titles = [...new Set(rows.map((one) => one.area))];
    const { chosen } = formed.joinedIn;
    return titles.map((title) => {
        const inArea = rows.filter((one) => one.area === title);
        const folded = inArea.filter((one) => one.state === 'pass' && one.extension === undefined);
        const open = inArea.filter((one) => !folded.includes(one));
        const programs = title === 'Programs';
        const differ = formed.drift.length;
        const picked = formed.drift.filter((one) => chosen[one.name] !== false).length;
        return {
            ...(programs && differ > 0
                ? { chosen: `${plural(differ, 'difference')} · ${String(picked)} chosen` }
                : {}),
            extras: programs ? extras : [],
            folded: folded.map((one) => settingOf(one, formed)),
            open: open.map((one) => settingOf(one, formed)),
            title,
        };
    });
}

function lineOf(checks: readonly Check[], now: number): Line {
    const read = checks.filter((one) => one.state !== 'unread');
    const ats = (read.length > 0 ? read : checks).map((one) => one.at);
    const last = read.length > 0 ? Math.min(...ats) : Math.max(...ats);
    if (read.length === 0) {
        return { kind: 'off', said: `Can't check · ${lastChecked(last, now)}` };
    }
    return {
        at: ago(now - last, now),
        failing: checks.some((one) => one.state === 'fail'),
        iso: new Date(last).toISOString(),
        kind: 'ring',
        pass: checks.filter((one) => one.state === 'pass').length,
        title: `${day(last)}, ${hm(last)}`,
        total: read.length,
    };
}

function bare(machine: string, line: Line, change: boolean): Seen {
    return { areas: [], change, checkNow: { label: 'Check now', off: true }, line, machine };
}

// invariant: the tab draws what machinefile.list answered, once per open: "Checking…" until it answers, the engine's
// sentence when it could not be read or refused, and its checks unmeasured while the source does not serve them.
export function seenOf(joinedIn: Joined): Seen {
    const { devices, machine, machinefile, now } = joinedIn;
    const place = placedOf(devices, machine);
    const change = place !== undefined && !place.isDevice;
    if (machinefile.kind === 'waiting') {
        return bare(machine, { kind: 'checking' }, change);
    }
    if (machinefile.kind === 'unread') {
        return bare(machine, { kind: 'refused', said: machinefile.said }, change);
    }
    const listed = machinefile.value;
    const kept = stampOf(machinefile, now);
    const keptOf = kept === undefined ? {} : { kept };
    if (listed.refused !== undefined) {
        return { ...bare(machine, { kind: 'refused', said: listed.refused }, change), ...keptOf };
    }
    const checks = servedOf(listed.checks);
    if (checks === undefined || place === undefined) {
        const matches = servedOf(listed.matches);
        const said =
            matches === undefined
                ? undefined
                : matches
                  ? 'Matches its Machinefile'
                  : 'Differs from its Machinefile';
        return {
            ...bare(machine, { kind: 'unmeasured', ...(said === undefined ? {} : { said }) }, change),
            ...keptOf,
        };
    }
    const entry = joinedIn.library.find((one) => one.id === place.machinefile);
    const lines = entry === undefined ? undefined : yamlOf(entry, checks);
    const formed: Formed = {
        drift: servedOf(listed.drift) ?? [],
        ...(entry === undefined ? {} : { entry }),
        joinedIn,
        ...(lines === undefined ? {} : { lines }),
        place,
    };
    const rows = checks.map((one) => joined(one, joinedIn.extensions, place, machine));
    const line = lineOf(checks, now);
    const checking = checks.some((one) => one.state === 'checking');
    return {
        areas: areasOf(rows, servedOf(listed.extras) ?? [], formed),
        change,
        checkNow: {
            label: checking ? 'Checking…' : 'Check now',
            off: line.kind !== 'ring' || checking,
        },
        ...keptOf,
        ...(entry === undefined ? {} : { library: entry.id }),
        line,
        machine,
        ...(lines === undefined ? {} : { technical: lines }),
    };
}
