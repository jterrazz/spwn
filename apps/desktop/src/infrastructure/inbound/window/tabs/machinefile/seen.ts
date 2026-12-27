import type {
    Call,
    Check,
    Device,
    Extra,
    LibraryEntry,
    MachineMachinefile,
    Need,
} from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import type { Pending, Read } from '../../../../../application/fleet/read.ts';
import { ago, day, hm, stampOf } from '../../../../../application/fleet/said.ts';
import { placedOf } from './fixes.ts';
import type { Placed } from './fixes.ts';
import type { Chosen } from './picked.ts';
import { countedOf, noneChecked, uncheckedOf } from './said.ts';
import { areasOf } from './settings.ts';
import type { Formed } from './settings.ts';
import { yamlOf } from './yaml.ts';

// value: where a setting's value comes from, its Machinefile, drawn as a glyph whose words are its tooltip
// value: and its accessible name.
export type Origin = {
    readonly glyph: 'file';
    readonly label: string;
};

// value: the verb of a setting: an act asked through the confirmation, the place the owner fixes it himself, the
// value: Apply or Keep choice of a program that differs.
// value: `doing` is an act under way, or done and not read again yet.
// value: `elsewhere` is what Spwn does not do from this window, said in plain words.
// value: `repair` is one app put right through the only step key of the plan that is about it alone.
export type Repair = { readonly key: string; readonly name: string; readonly plugin: string };
export type Verb =
    | { readonly busy: boolean; readonly kind: 'doing'; readonly said: string }
    | { readonly call: Call; readonly hover: boolean; readonly kind: 'act'; readonly label: string }
    | { readonly kind: 'elsewhere'; readonly said: string }
    | { readonly kind: 'pick'; readonly name: string }
    | { readonly kind: 'place'; readonly route?: string; readonly where: string }
    | { readonly kind: 'repair'; readonly label: string; readonly repair: Repair }
    | { readonly kind: 'unavailable'; readonly label: string; readonly reason: string };

export type Value =
    | { readonly have: string; readonly kind: 'diff'; readonly want: string }
    | { readonly kind: 'plain'; readonly text: string };

// value: what a setting's check says beside it: passed (its word and stamp in the tooltip), checking, can't check,
// value: or failed with what it read.
export type Said =
    | { readonly kind: 'checking' }
    | { readonly kind: 'fail'; readonly read?: string; readonly word?: string }
    | { readonly kind: 'note'; readonly said: string }
    | { readonly kind: 'pass'; readonly title: string }
    | { readonly kind: 'unread'; readonly said: string };

// value: `facts` stand in place of a check's own when the row is an app, which is no check to run again.
export type Detail = {
    readonly again: Call;
    readonly againOff: boolean;
    readonly declared: string;
    readonly expected: string;
    readonly facts?: readonly (readonly [string, string])[];
    readonly how: string;
    // value: what to do by hand when the button of the row is not enough.
    readonly otherwise?: string;
    readonly read: string;
    readonly verb?: Verb;
    readonly when?: string;
    readonly why?: string;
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
    readonly update?: Verb;
};

// value: the ring line: the ring with the passing checks of all, with those not read and the other settings that differ
// value: said beside it, or a ring-less dot when none could be read; `counted` is what it counts, the checks that the
// value: Machines list counts alone and the programs;
// value: the engine's sentence when the read failed; "Checking…" until machinefile.list answers.
export type Line =
    | {
          readonly at: string;
          readonly counted?: string;
          readonly failing: boolean;
          readonly iso: string;
          readonly kind: 'ring';
          readonly others: number;
          readonly pass: number;
          readonly title: string;
          readonly total: number;
          readonly unread: number;
      }
    | { readonly kind: 'checking' }
    | { readonly kind: 'off'; readonly said: string }
    | { readonly kind: 'refused'; readonly said: string }
    | { readonly kind: 'unmeasured'; readonly said?: string };

export type Seen = {
    readonly areas: readonly Area[];
    readonly change: boolean;
    readonly checkNow: { readonly label: string; readonly off: boolean };
    readonly kept?: string;
    readonly library?: string;
    readonly line: Line;
    readonly machine: string;
    readonly reread?: string;
    readonly technical?: readonly string[];
};

// value: what the tab is formed from: the machine, the Machinefile read once per open, and the fleet's reads it joins.
export type Joined = {
    readonly chosen: Chosen;
    readonly devices: readonly Device[];
    readonly library: readonly LibraryEntry[];
    readonly machine: string;
    readonly machinefile: Read<MachineMachinefile>;
    readonly needs: readonly Need[];
    readonly now: number;
};

const NONE = { at: 0, changed: 0, unread: 0 };

// invariant: a reason and a date the line above says for every row are said by no row again.
const saidOnce = (rows: readonly Setting[], line: Line): readonly Setting[] =>
    rows.map((row) =>
        line.kind === 'off' && row.check.kind === 'unread' && line.said.startsWith(row.check.said)
            ? { ...row, check: { ...row.check, said: uncheckedOf(0, 0) } }
            : row,
    );

// value: when the oldest of what was read was read, or, with nothing read, the last time it was tried.
const readAt = (read: readonly Check[], tried: readonly number[]): number =>
    read.length > 0 ? Math.min(...read.map((one) => one.at)) : Math.max(...tried);

// invariant: the ring is full only when everything was read and nothing differs: what was not read, and the changes that
// invariant: are no app and no check, count in it and are said beside it.
function lineOf(
    { apart = NONE, checked: runAt }: MachineMachinefile,
    checks: readonly Check[],
    now: number,
): Line {
    if (runAt === 0) {
        return {
            kind: 'ring',
            at: '',
            others: 0,
            unread: 0,
            iso: '',
            title: 'Not checked yet',
            pass: 0,
            total: 0,
            failing: false,
        };
    }
    const read = checks.filter((one) => one.state !== 'unread');
    const { at, changed: others, unread: unknown } = apart;
    const last = runAt ?? readAt(read, [at, ...checks.map((one) => one.at)]);
    if (read.length + others === 0) {
        const whys = checks.map((one) => one.why);
        return { kind: 'off', said: noneChecked(whys, last, now) };
    }
    return {
        at: ago(now - last, now),
        counted: countedOf(checks),
        failing: others > 0 || checks.some((one) => one.state === 'fail'),
        iso: new Date(last).toISOString(),
        kind: 'ring',
        others,
        pass: checks.filter((one) => one.state === 'pass').length,
        title: `${day(last)}, ${hm(last)}`,
        total: checks.length + others + unknown,
        unread: checks.length - read.length + unknown,
    };
}

function bare(machine: string, line: Line, change: boolean): Seen {
    return { areas: [], change, checkNow: { label: 'Check now', off: true }, line, machine };
}

function unmeasured(listed: MachineMachinefile): Line {
    const matches = servedOf(listed.matches);
    if (matches === undefined) {
        return { kind: 'unmeasured' };
    }
    return {
        kind: 'unmeasured',
        said: matches ? 'Matches its Machinefile' : 'Differs from its Machinefile',
    };
}

function checked(
    joinedIn: Joined,
    listed: MachineMachinefile,
    checks: readonly Check[],
    place: Placed,
): Seen {
    const { machine, now } = joinedIn;
    const entry = joinedIn.library.find((one) => one.id === place.machinefile);
    const lines = entry === undefined ? undefined : yamlOf(entry, checks);
    const formed: Formed = {
        canRetry: listed.checked !== undefined,
        alone: listed.plan?.alone,
        drift: servedOf(listed.drift) ?? [],
        ...(entry === undefined ? {} : { entry }),
        joinedIn,
        ...(lines === undefined ? {} : { lines }),
    };
    const line = lineOf(listed, checks, now);
    const checking = checks.some((one) => one.state === 'checking');
    return {
        areas: areasOf(checks, servedOf(listed.extras) ?? [], formed).map((area) => ({
            ...area,
            folded: saidOnce(area.folded, line),
            open: saidOnce(area.open, line),
        })),
        change: !place.isDevice,
        checkNow: {
            label: checking ? 'Checking…' : 'Check now',
            off: (listed.checked === undefined && line.kind !== 'ring') || checking,
        },
        ...(entry === undefined ? {} : { library: entry.id }),
        line,
        machine,
        ...(lines === undefined ? {} : { technical: lines }),
    };
}

// invariant: a Machinefile that could not be read is said in the window's words with its repair, never as the engine's
// invariant: sentence alone: the same words for a device and a machine, with the engine's reason kept, and Check now
// invariant: as the repair; a device follows its own Machinefile, so a failed read never says it has none.
export function refusedOf(said: string, device: boolean): Line {
    const why = said.trim().replace(/\.$/u, '');
    const whose = device ? "This device's" : 'Its';
    return {
        kind: 'refused',
        said: `${whose} Machinefile could not be read${why === '' ? '' : ` (${why})`}. Check now asks again.`,
    };
}

function listedOf(joinedIn: Joined, listed: MachineMachinefile, change: boolean): Seen {
    const { machine } = joinedIn;
    const place = placedOf(joinedIn.devices, machine);
    const checks = servedOf(listed.checks);
    if (listed.refused !== undefined) {
        return bare(machine, refusedOf(listed.refused, place?.isDevice === true), change);
    }
    return checks === undefined || place === undefined
        ? bare(machine, unmeasured(listed), change)
        : checked(joinedIn, listed, checks, place);
}

// value: the ring line says the age of what it draws, so a second read under way or failed only adds its own words.
function rereadOf({ refresh }: { readonly refresh?: Pending }): Pick<Seen, 'reread'> {
    const reread = refresh?.kind === 'unread' ? refresh.said : refresh?.acting;
    return reread === undefined ? {} : { reread };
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
        return bare(machine, refusedOf(machinefile.said, place?.isDevice === true), change);
    }
    const seen = listedOf(joinedIn, machinefile.value, change);
    if (seen.line.kind === 'ring' && seen.line.iso !== '') {
        return { ...seen, ...rereadOf(machinefile) };
    }
    const kept = stampOf(machinefile, now);
    return kept === undefined ? seen : { ...seen, kept };
}
