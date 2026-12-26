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

    test('what is neither an app nor a check is counted, never left out in silence', () => {
        // Given - an app there, a key that differs and a kind of row this window does not know
        const rows = [app('bun', 'present'), KEY, { ...KEY, kind: 'later' as const }];

        const alone = listing([app('bun', 'present')]);

        // Then - each has its count, and a file of apps alone has none
        expect(rowsOf(listing(rows), AT).apart).toStrictEqual({ at: AT, changed: 1, unread: 1 });
        expect(rowsOf(alone, AT).apart).toBeUndefined();
    });

    test('what was not read has no time of its own', () => {
        // Given - an app that was read and one that was not
        const { checks } = readOf([app('bun', 'present'), app('jq', 'unknown')]);

        // Then - only the first is dated
        expect(checks.map((one) => one.at)).toStrictEqual([AT, 0]);
    });

    test('only a failed check that names a service is met by signing in to it', () => {
        // Given - the same check failed and passing, and one that failed for another reason
        const read = readOf([
            check('github-auth', 'needs a look', { fix: 'gh auth login', signin: 'gh' }),
            check('npm-auth', 'as expected', { signin: 'npm' }),
            check('firewall', 'needs a look', { fix: 'System Settings' }),
        ]);

        // Then - the service it names is the one to sign in to
        expect(read.checks.map(({ fix }) => fix)).toStrictEqual([
            { account: 'gh', otherwise: 'gh auth login', verb: 'Sign in' },
            { where: 'Machinefile' },
            { where: 'System Settings' },
        ]);
    });

    test('an app keeps what a person did by hand to what it placed, and still passes', () => {
        // Given - an app untouched, and one whose file is gone, one changed, and one in a state said later
        const made = { fix: 'Install it again', why: 'its file' };
        const read = readOf([
            app('bun', 'present'),
            ...['gone', 'changed', 'later'].map((state) =>
                app(state, 'present', { handmade: { ...made, state } }),
            ),
        ]);

        // Then - each says it, a state this window does not know as a change, and none fails
        expect(read.checks.map((one) => [one.state, one.app?.handmade])).toStrictEqual([
            ['pass', undefined],
            ['pass', { ...made, state: 'gone' }],
            ['pass', { ...made, state: 'changed' }],
            ['pass', { ...made, state: 'changed' }],
        ]);
    });

    test('a listing with no rows, or one row nobody can read, serves none of them', () => {
        // Given - an answer without rows, and a row without its name
        const nameless = { files: [{ rows: [app('bun', 'present'), { kind: 'item' }] }] };

        // Then - no row and a broken row leave the apps unserved rather than half drawn
        expect(rowsOf({ files: [] }, AT)).toStrictEqual({});
        expect(rowsOf(nameless, AT)).toStrictEqual({});
    });

    test('what was not read says why in words, without the name of its cause', () => {
        // Given - a silent machine, and a setting its system did not tell
        const whys = [
            'it could not be read: ssh.machine-unreachable: the machine did not answer over SSH',
            'it could not be read: FileVault could not be read on the host: exit 1',
        ];
        const { checks } = readOf(
            whys.map((why, at) => check(`setting-${String(at)}`, 'not read', { why })),
        );

        // Then - one short reason each
        expect(checks.map(({ why }) => why)).toStrictEqual([
            'the machine did not answer',
            'FileVault could not be read on the host: exit 1',
        ]);
    });
});
