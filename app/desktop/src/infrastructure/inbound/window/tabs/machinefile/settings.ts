import type { Drift, Extra, LibraryEntry } from '../../../../../application/fleet/model.ts';
import { checkNamed, plural, stamp } from '../../../../../application/fleet/said.ts';
import { originOf, rowVerb } from './fixes.ts';
import type { Placed, Row } from './fixes.ts';
import { appliedOf } from './picked.ts';
import { lastChecked } from './said.ts';
import type { Area, Joined, Said, Setting, Value } from './seen.ts';
import { declaredAt } from './yaml.ts';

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

export type Formed = {
    readonly canRetry: boolean;
    readonly drift: readonly Drift[];
    readonly entry?: LibraryEntry;
    readonly joinedIn: Joined;
    readonly lines?: readonly string[];
    readonly place: Placed;
};

const nameOf = (row: Row, library: readonly LibraryEntry[]): string =>
    row.area === 'Programs' ? row.name : checkNamed(row.name, library);

// invariant: where a failing check is met is said in its row, which never leaves, and not a second time under it.
function verbUnder(row: Row, verb: ReturnType<typeof rowVerb>): ReturnType<typeof rowVerb> {
    if (verb?.kind === 'place') {
        return undefined;
    }
    const failed = row.state === 'fail' && row.area !== 'Programs';
    return failed || row.extension !== undefined ? verb : undefined;
}

function settingOf(row: Row, formed: Formed): Setting {
    const { drift, entry, joinedIn, lines, place } = formed;
    const { library, machine, now } = joinedIn;
    const name = nameOf(row, library);
    const verb = rowVerb(row, place, joinedIn);
    const unread = row.state === 'unread';
    const under = verbUnder(row, verb);
    return {
        check: saidOf(row, now),
        detail: {
            again: { inputs: { machine, only: row.id }, name: 'checks.run', windowCheck: name },
            againOff: unread && !formed.canRetry,
            declared: declaredAt(entry, lines, row) ?? '—',
            expected: row.want,
            how: row.check,
            read: unread ? '—' : row.have,
            ...(under === undefined ? {} : { verb: under }),
            when: unread ? lastChecked(row.at, now) : stamp(row.at, now),
        },
        id: row.id,
        key: `${machine}:${row.extension?.id ?? row.id}`,
        name,
        origin: originOf(row, place),
        value: valueOf(row, drift),
        ...(verb === undefined ? {} : { verb }),
    };
}

// invariant: a passing setting of the Machinefile alone folds into its area's "N pass"; a failing, checking or unread
// one, and every one an extension sets, stays open, in the Machinefile's order.
export function areasOf(
    rows: readonly Row[],
    extras: readonly Extra[],
    formed: Formed,
): readonly Area[] {
    const titles = [...new Set(rows.map((one) => one.area))];
    const { chosen } = formed.joinedIn;
    return titles.map((title) => {
        const inArea = rows.filter((one) => one.area === title);
        const folded = inArea.filter((one) => one.state === 'pass' && one.extension === undefined);
        const open = inArea.filter((one) => !folded.includes(one));
        const programs = title === 'Programs';
        const differ = formed.drift.length;
        const picked = appliedOf(
            formed.drift.map((one) => one.name),
            chosen,
        ).length;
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
