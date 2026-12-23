import { describe, expect, test } from 'vitest';

import { servedOf } from '../../../../../application/fleet/read.ts';
import { rowsOf } from '../rows.ts';
import { app, check, KEY, listing } from './drift.ts';

const AT = 7;
type Rows = Parameters<typeof listing>[0];
const readOf = (rows: Rows) => {
    const { checks = [], extras = [] } = rowsOf(listing(rows), AT);
    return { checks: servedOf(checks) ?? [], extras };
};
const statesOf = (rows: Rows) =>
    readOf(rows).checks.map(({ app: read, id, state }) => [id, read?.state, state]);

describe('rows', () => {
    test('only an app found there passes, and one that was not read never fails', () => {
        // Given - one app in each state an engine says, and one it may say later
        const rows = ['present', 'absent', 'outdated', 'changed', 'unknown', 'paused'].map((one) =>
            app(one, one),
        );

        // Then - each keeps its state, and what this window does not know is not read
        expect(statesOf(rows)).toStrictEqual([
            ['@spwn/present', 'present', 'pass'],
            ['@spwn/absent', 'absent', 'fail'],
            ['@spwn/outdated', 'outdated', 'fail'],
            ['@spwn/changed', 'changed', 'fail'],
            ['@spwn/unknown', 'unknown', 'unread'],
            ['@spwn/paused', 'unknown', 'unread'],
        ]);
    });

    test('a row of a whole key is neither an app nor a check, and what is left over stands apart', () => {
        // Given - an app, a check, a key and something no longer declared
        const read = readOf([
            app('bun', 'present'),
            KEY,
            app('jq', 'extra', { have: '1.7' }),
            check('screen-lock', 'as expected'),
        ]);

        // Then - two rows are drawn and one is left over
        expect(read.checks.map(({ area, id }) => [area, id])).toStrictEqual([
            ['Programs', '@spwn/bun'],
            ['Settings', 'screen-lock'],
        ]);
        expect(read.extras).toStrictEqual([{ have: '1.7', name: '@spwn/jq', plugin: '@spwn/jq' }]);
    });

    test('only a failed check that names a service is met by signing in to it', () => {
        // Given - the same check failed and passing, and one that failed for another reason
        const read = readOf([
            check('gh-signed-in', 'needs a look', { fix: 'gh auth login', signin: 'gh' }),
            check('npm-signed-in', 'as expected', { signin: 'npm' }),
            check('firewall', 'needs a look', { fix: 'System Settings' }),
        ]);

        // Then - the service it names is the one to sign in to
        expect(read.checks.map(({ fix }) => fix)).toStrictEqual([
            { account: 'gh', verb: 'Sign in' },
            { where: 'Machinefile' },
            { where: 'System Settings' },
        ]);
    });

    test('a listing with no rows, or one row nobody can read, serves none of them', () => {
        // Given - an older engine, and a row without its name
        const nameless = { files: [{ rows: [app('bun', 'present'), { kind: 'item' }] }] };

        // Then - an older engine and a broken row leave the apps unserved rather than half drawn
        expect(rowsOf({ files: [] }, AT)).toStrictEqual({});
        expect(rowsOf(nameless, AT)).toStrictEqual({});
    });
});
