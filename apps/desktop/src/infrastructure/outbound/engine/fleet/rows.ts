import type { App, Handmade } from '../../../../application/fleet/apps.ts';
import type { Check, Extra, MachineMachinefile } from '../../../../application/fleet/model.ts';
import { plainWords } from '../worded.ts';
import { everyOf, isObject, textOf } from './asked.ts';

type Rows = Partial<Pick<MachineMachinefile, 'apart' | 'checks' | 'extras'>>;

const APPS: Readonly<Record<string, App['state']>> = {
    absent: 'absent',
    changed: 'changed',
    outdated: 'outdated',
    present: 'present',
};
const CHECKS: Readonly<Record<string, Check['state']>> = {
    'as expected': 'pass',
    'needs a look': 'fail',
};

const given = <K extends string>(row: unknown, keys: readonly K[]): Partial<Record<K, string>> => {
    const held: Partial<Record<K, string>> = {};
    for (const key of keys) {
        const said = textOf(row, key);
        if (said !== undefined && said !== '') {
            held[key] = said;
        }
    }
    return held;
};

// invariant: a failing check that names a service to sign in to is met by that sign in, any other where the engine says.
function fixOf(row: unknown, state: Check['state']): Check['fix'] {
    const account = textOf(row, 'signin');
    const fix = textOf(row, 'fix');
    return state === 'fail' && account !== undefined && account !== ''
        ? { account, ...(fix === undefined ? {} : { otherwise: fix }), verb: 'Sign in' }
        : { where: fix ?? 'Machinefile' };
}

const SILENT = /machine-unreachable|hypervisor\.(?:cut|silent)/u;

// value: why a check was not read, in words: the engine says it under the names of its causes.
function unreadWhy(row: unknown): Pick<Check, 'why'> {
    const { why } = given(row, ['why']);
    if (why === undefined) {
        return {};
    }
    const said = plainWords(why.replace(/^it could not be read: /u, ''));
    if (SILENT.test(why)) {
        return { why: 'the machine did not answer' };
    }
    return said === '' ? {} : { why: said };
}

// value: one check of a machine, as a row of the engine says it. A state this window does not know is not read.
export function checkOf(row: unknown, at: number | undefined): Check | undefined {
    const id = textOf(row, 'item');
    const said = textOf(row, 'state');
    if (id === undefined || said === undefined) {
        return undefined;
    }
    const state = at === undefined ? 'unread' : (CHECKS[said] ?? 'unread');
    return {
        id,
        name: id,
        check: id,
        area: 'Settings',
        at: at ?? 0,
        fix: fixOf(row, state),
        have: textOf(row, 'have') ?? '—',
        want: textOf(row, 'want') ?? '—',
        state,
        ...(state === 'unread' ? unreadWhy(row) : given(row, ['why'])),
    };
}

// value: what a person did by hand, as a row says it; a state this window does not know is said changed.
function handmadeOf(row: unknown): Pick<App, 'handmade'> {
    const said: unknown = isObject(row) ? row.handmade : undefined;
    if (said === undefined) {
        return {};
    }
    const { fix = '', why = '' } = given(said, ['fix', 'why']);
    const state: Handmade['state'] = textOf(said, 'state') === 'gone' ? 'gone' : 'changed';
    return { handmade: { fix, state, why } };
}

// invariant: only an app the engine found there passes, and only one it found otherwise fails. Any other is not read.
function appOf(row: unknown, at: number): Check | undefined {
    const plugin = textOf(row, 'item');
    const said = textOf(row, 'state');
    if (plugin === undefined || said === undefined) {
        return undefined;
    }
    const state = APPS[said] ?? 'unknown';
    const { have = '', latest, want } = given(row, ['have', 'latest', 'want']);
    return {
        app: { plugin, state, ...given(row, ['fix', 'manager', 'package']), ...handmadeOf(row) },
        area: 'Programs',
        at,
        check: plugin,
        fix: { where: 'Machinefile' },
        have,
        id: plugin,
        name: plugin,
        state: state === 'present' ? 'pass' : state === 'unknown' ? 'unread' : 'fail',
        want: (state === 'outdated' ? latest : want) ?? '',
        ...given(row, ['why']),
    };
}

function extraOf(row: unknown): Extra | undefined {
    const plugin = textOf(row, 'item');
    return plugin === undefined
        ? undefined
        : { have: textOf(row, 'have') ?? '', name: plugin, plugin };
}

// value: what was not read has no time of its own, so none is said.
const dated = (one: Check | undefined): Check | undefined =>
    one?.state === 'unread' ? { ...one, at: 0 } : one;

const KINDS = new Set(['check', 'item', 'key']);
const is = (kind: string, row: unknown): boolean => textOf(row, 'kind') === kind;
const left = (row: unknown): boolean => textOf(row, 'state') === 'extra';

// invariant: the apps and the checks of a machine are served together or not at all: a file listed without its rows, or
// invariant: with one that cannot be read, serves none. A row of a whole Machinefile key is neither, and one of a kind
// invariant: this window does not know is not read: both are counted, so nothing that differs is left out in silence.
export function rowsOf(answer: unknown, at: number): Rows {
    const files: unknown = isObject(answer) ? answer.files : undefined;
    const followed: unknown = Array.isArray(files) ? files[0] : undefined;
    const rows: unknown = isObject(followed) ? followed.rows : undefined;
    if (!Array.isArray(rows)) {
        return {};
    }
    const listed: readonly unknown[] = rows;
    const items = listed.filter((one) => is('item', one));
    const apps = everyOf(
        items.filter((one) => !left(one)),
        (one) => dated(appOf(one, at)),
    );
    const checks = everyOf(
        listed.filter((one) => is('check', one)),
        (one) => dated(checkOf(one, at)),
    );
    const extras = everyOf(items.filter(left), extraOf);
    const changed = listed.filter((one) => is('key', one)).length;
    const unread = listed.filter((one) => !KINDS.has(textOf(one, 'kind') ?? '')).length;
    return apps === undefined || checks === undefined || extras === undefined
        ? {}
        : {
              checks: [...apps, ...checks],
              extras,
              ...(changed + unread === 0 ? {} : { apart: { at, changed, unread } }),
          };
}
