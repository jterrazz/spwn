import { appNamed } from '../../../../../application/fleet/apps.ts';
import type {
    Check,
    Drift,
    Extra,
    LibraryEntry,
    Plan,
} from '../../../../../application/fleet/model.ts';
import { checkNamed, plural, stamp } from '../../../../../application/fleet/said.ts';
import { factsOfApp, isApp, repairOf, saidOfApp, valueOfApp } from './apps.ts';
import { rowVerb } from './fixes.ts';
import { appliedOf } from './picked.ts';
import { uncheckedOf } from './said.ts';
import type { Area, Joined, Origin, Said, Setting, Value } from './seen.ts';
import { updateAll } from './updates.ts';
import { declaredAt } from './yaml.ts';

const signedOut = (row: Check): boolean =>
    row.state === 'fail' && 'verb' in row.fix && row.fix.verb === 'Sign in';

function saidOf(row: Check, now: number): Said {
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
            return { kind: 'unread', said: uncheckedOf(row.at, now, row.why) };
        }
    }
}

function valueOf(row: Check, drift: readonly Drift[]): Value {
    if (isApp(row)) {
        return valueOfApp(row);
    }
    if (row.state === 'fail' && row.area === 'Programs') {
        const program = drift.find((one) => one.name === row.name);
        return { have: program?.have ?? row.have, kind: 'diff', want: program?.want ?? row.want };
    }
    // value: a sign in says « Signed out » alone; what is expected of it stays in its detail.
    return { kind: 'plain', text: signedOut(row) ? '' : row.want };
}

export type Formed = {
    readonly alone: Plan['alone'];
    readonly canRetry: boolean;
    readonly drift: readonly Drift[];
    readonly entry?: LibraryEntry;
    readonly joinedIn: Joined;
    readonly lines?: readonly string[];
};

const nameOf = (row: Check, library: readonly LibraryEntry[]): string =>
    row.app === undefined
        ? row.area === 'Programs'
            ? row.name
            : checkNamed(row.name, library)
        : appNamed(row.app.plugin, library);

// invariant: where a failing check is met is said in its row, which never leaves, and not a second time under it.
function verbUnder(row: Check, verb: ReturnType<typeof rowVerb>): ReturnType<typeof rowVerb> {
    if (verb?.kind === 'place') {
        return undefined;
    }
    return row.state === 'fail' && row.area !== 'Programs' ? verb : undefined;
}

// invariant: a check that was not read says why in its row, so its detail holds the date alone, and none without a why.
function datedOf(row: Check, now: number): Pick<Setting['detail'], 'when' | 'why'> {
    const unread = row.state === 'unread';
    return {
        ...(row.why === undefined || unread ? {} : { why: row.why }),
        ...(row.at === 0 || (unread && row.why === undefined) ? {} : { when: stamp(row.at, now) }),
    };
}

const DECLARED: Origin = { glyph: 'file', label: 'From its Machinefile' };

function settingOf(row: Check, formed: Formed): Setting {
    const { alone, drift, entry, joinedIn, lines } = formed;
    const { library, machine, now } = joinedIn;
    const name = nameOf(row, library);
    const verb = isApp(row) ? repairOf(row, alone, { library, machine }) : rowVerb(row, joinedIn);
    const unread = row.state === 'unread';
    const under = verbUnder(row, verb);
    return {
        check: saidOf(row, now),
        detail: {
            again: { inputs: { machine, only: row.id }, name: 'checks.run', windowCheck: name },
            againOff: unread && !formed.canRetry,
            declared: declaredAt(entry, lines, row) ?? '—',
            expected: row.want,
            ...(isApp(row) ? { facts: factsOfApp(row, now) } : {}),
            how: row.check,
            ...('otherwise' in row.fix && row.fix.otherwise !== undefined
                ? { otherwise: row.fix.otherwise }
                : {}),
            read: unread ? '—' : row.have,
            ...(under === undefined ? {} : { verb: under }),
            ...datedOf(row, now),
        },
        id: row.id,
        key: `${machine}:${row.id}`,
        name,
        origin: DECLARED,
        value: valueOf(row, drift),
        ...(verb === undefined ? {} : { verb }),
    };
}

// invariant: only a passing setting folds into its area's "N in order", and only with nothing changed by hand; a failing,
// checking or unread one stays open, in the Machinefile's order.
export function areasOf(
    rows: readonly Check[],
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
        const folded = inArea.filter(
            (one) => one.state === 'pass' && one.app?.handmade === undefined,
        );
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
                      formed.joinedIn.machine,
                  )
                : {}),
        };
    });
}
