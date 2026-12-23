import { appNamed } from '../../../../../application/fleet/apps.ts';
import type { Drift, Extra, LibraryEntry, Plan } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { checkNamed, plural, stamp } from '../../../../../application/fleet/said.ts';
import { factsOfApp, isApp, repairOf, saidOfApp, valueOfApp } from './apps.ts';
import { originOf, rowVerb } from './fixes.ts';
import type { Placed, Row } from './fixes.ts';
import { appliedOf } from './picked.ts';
import { lastChecked } from './said.ts';
import type { Area, Joined, Said, Setting, Value } from './seen.ts';
import { updateAll } from './updates.ts';
import { declaredAt } from './yaml.ts';

const signedOut = (row: Row): boolean =>
    row.state === 'fail' && 'verb' in row.fix && row.fix.verb === 'Sign in';

function saidOf(row: Row, now: number): Said {
    if (isApp(row)) {
        return saidOfApp(row, now);
    }
    switch (row.state) {
        case 'checking': {
            return { kind: 'checking' };
        }
        case 'fail': {
            if (signedOut(row)) {
                return { kind: 'fail', word: 'Signed out' };
            }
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
    if (isApp(row)) {
        return valueOfApp(row);
    }
    if (row.state === 'fail' && row.area === 'Programs') {
        const program = drift.find((one) => one.name === row.name);
        return { have: program?.have ?? row.have, kind: 'diff', want: program?.want ?? row.want };
    }
    // value: a sign in says « Signed out » alone; what is expected of it stays in its detail.
    return { kind: 'plain', text: signedOut(row) ? '' : row.value };
}

export type Formed = {
    readonly alone: Plan['alone'];
    readonly canRetry: boolean;
    readonly drift: readonly Drift[];
    readonly entry?: LibraryEntry;
    readonly joinedIn: Joined;
    readonly lines?: readonly string[];
    readonly place: Placed;
};

const nameOf = (row: Row, library: readonly LibraryEntry[]): string =>
    row.app === undefined
        ? row.area === 'Programs'
            ? row.name
            : checkNamed(row.name, library)
        : appNamed(row.app.plugin, library);

// invariant: where a failing check is met is said in its row, which never leaves, and not a second time under it.
function verbUnder(row: Row, verb: ReturnType<typeof rowVerb>): ReturnType<typeof rowVerb> {
    if (verb?.kind === 'place') {
        return undefined;
    }
    const failed = row.state === 'fail' && row.area !== 'Programs';
    return failed || row.extension !== undefined ? verb : undefined;
}

// value: how a command names the machine of a place; a device is where its commands run already.
function onOf({ device, isDevice }: Placed, machine: string): string {
    const name = (servedOf(device.machines) ?? []).find((one) => one.id === machine)?.name;
    return isDevice || name === undefined ? '' : ` --on ${name}`;
}

// value: the machine an act of this tab is made on; a device is none.
const guestOf = ({ isDevice }: Placed, machine: string): { readonly machine?: string } =>
    isDevice ? {} : { machine };

function settingOf(row: Row, formed: Formed): Setting {
    const { alone, drift, entry, joinedIn, lines, place } = formed;
    const { library, machine, now } = joinedIn;
    const name = nameOf(row, library);
    const verb = isApp(row)
        ? repairOf(row, alone, { library, ...guestOf(place, machine) })
        : rowVerb(row, place, joinedIn);
    const unread = row.state === 'unread';
    const under = verbUnder(row, verb);
    return {
        check: saidOf(row, now),
        detail: {
            again: { inputs: { machine, only: row.id }, name: 'checks.run', windowCheck: name },
            againOff: unread && !formed.canRetry,
            declared: declaredAt(entry, lines, row) ?? '—',
            expected: row.want,
            ...(isApp(row) ? { facts: factsOfApp(row, now, onOf(place, machine)) } : {}),
            how: row.check,
            read: unread ? '—' : row.have,
            ...(under === undefined ? {} : { verb: under }),
            ...(row.why === undefined ? {} : { why: row.why }),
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

// invariant: a passing setting of the Machinefile alone folds into its area's "N in order"; a failing, checking or unread
// one, and every one an extension sets, stays open, in the Machinefile's order.
export function areasOf(
    rows: readonly Row[],
    extras: readonly Extra[],
    formed: Formed,
): readonly Area[] {
    const titles = [
        ...new Set([...rows.map((one) => one.area), ...(extras.length > 0 ? ['Programs'] : [])]),
    ];
    const { chosen, library } = formed.joinedIn;
    const others = extras.map((one) =>
        one.plugin === undefined ? one : { ...one, name: appNamed(one.plugin, library) },
    );
    return titles.map((title) => {
        const inArea = rows.filter((one) => one.area === title);
        const folded = inArea.filter((one) => one.state === 'pass' && one.extension === undefined);
        const open = inArea.filter((one) => !folded.includes(one));
        const programs = title === 'Programs';
        const wrong = inArea.filter((one) => isApp(one) && one.state === 'fail').length;
        const differ = formed.drift.length;
        const picked = appliedOf(
            formed.drift.map((one) => one.name),
            chosen,
        ).length;
        return {
            ...(programs && differ > 0
                ? { chosen: `${plural(differ, 'difference')} · ${String(picked)} chosen` }
                : wrong > 0
                  ? { chosen: plural(wrong, 'difference') }
                  : {}),
            extras: programs ? others : [],
            folded: folded.map((one) => settingOf(one, formed)),
            open: open.map((one) => settingOf(one, formed)),
            title,
            ...(programs
                ? updateAll(
                      inArea.filter(isApp).filter(({ app }) => app.state === 'outdated'),
                      guestOf(formed.place, formed.joinedIn.machine).machine,
                  )
                : {}),
        };
    });
}
