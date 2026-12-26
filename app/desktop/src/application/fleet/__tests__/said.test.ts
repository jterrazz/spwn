import { describe, expect, test } from 'vitest';

import { libraryOf } from '../../../infrastructure/outbound/engine/fleet/documents.ts';
import {
    ago,
    asOf,
    capital,
    checkNamed,
    NB,
    needLine,
    needsNamed,
    stamp,
    stampOf,
    usually,
} from '../said.ts';
import { pinnedToUtc } from './zone.ts';

// value: the proof harness's clock, 2026-12-13 10:00 UTC; the hours are said in UTC, which the suite pins.
const NOW = Date.parse('2026-12-13T10:00:00Z');
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const TITLED = {
    sources: [
        {
            source: 'spwn',
            kinds: [
                {
                    kind: 'plugin',
                    files: [
                        { name: '@spwn/clock-synced', summary: 'The clock.', title: 'Clock check' },
                    ],
                },
            ],
        },
    ],
};

describe('said', () => {
    test('a sentence starts with a capital, and a name that has one inside keeps its own spelling', () => {
        // Given - words, and the names of two systems at the start of others
        const words = [
            "software developer's computer",
            "macOS app developer's computer",
            'iOS build',
            '',
        ];

        // Then - never MacOS nor IOS
        expect(words.map(capital)).toStrictEqual([
            "Software developer's computer",
            "macOS app developer's computer",
            'iOS build',
            '',
        ]);
    });

    pinnedToUtc();

    test('the usual time of an act is rounded, and is left out when nobody would wait for it', () => {
        // Given - an act nobody timed, one of four seconds, and longer ones
        // Then - only a time worth waiting for is said
        expect([undefined, 4000, 17_000, 58_000, 128_000].map((ms) => usually(ms))).toStrictEqual([
            undefined,
            undefined,
            `Usually takes about 15${NB}s`,
            `Usually takes about 1${NB}min`,
            `Usually takes about 2${NB}min`,
        ]);
    });

    test('an age is said as the demo says it: now, seconds, minutes, hours, then the day it was', () => {
        // Given - ages around each threshold of the demo's `ago` (util.js)
        // Then - "now" under 5 s, rounded seconds, minutes and hours, and the day once a day has passed
        expect([
            ago(4999, NOW),
            ago(5000, NOW),
            ago(59_400, NOW),
            ago(6 * MINUTE, NOW),
            ago(HOUR - 1, NOW),
            ago(2 * HOUR, NOW),
            ago(DAY - 1, NOW),
            ago(DAY, NOW),
            ago(30 * HOUR, NOW),
        ]).toStrictEqual([
            'now',
            `5${NB}s ago`,
            `59${NB}s ago`,
            `6${NB}min ago`,
            `60${NB}min ago`,
            `2${NB}h ago`,
            `24${NB}h ago`,
            'Dec 12',
            'Dec 12',
        ]);
    });

    test('an instant is said by its hour, and by its day too once it is more than twenty hours old', () => {
        // Given - instants 6 min, exactly 20 h and a day old
        // Then - the hour alone up to 20 h, the day and the hour past it (the demo's `stamp`)
        expect([
            stamp(NOW - 6 * MINUTE, NOW),
            stamp(NOW - 20 * HOUR, NOW),
            stamp(NOW - DAY, NOW),
        ]).toStrictEqual(['09:54', '14:00', 'Dec 12, 10:00']);
    });

    test('a value kept says when it was read: the hour today, the day before', () => {
        // Given - the values this proof names
        // Then - the stamps, the day alone at a device's scale
        expect(asOf(NOW - 12_000, NOW, 'block')).toBe('as of 09:59');
        expect(asOf(NOW - 78 * MINUTE, NOW, 'block')).toBe('as of 08:42');
        expect(asOf(Date.parse('2026-12-09T10:02:00Z'), NOW, 'block')).toBe('as of Dec 9, 10:02');
        expect(asOf(NOW - 3 * DAY, NOW, 'device')).toBe('as of Dec 10');
    });

    test('a live value carries no stamp; a kept one does; one never read carries none', () => {
        // Given - the values this proof names
        // Then - only the kept read is stamped
        expect(
            stampOf({ at: NOW - 5 * MINUTE, kept: false, kind: 'read', value: 1 }, NOW),
        ).toBeUndefined();
        expect(stampOf({ at: NOW - 5 * MINUTE, kept: true, kind: 'read', value: 1 }, NOW)).toBe(
            'as of 09:55',
        );
        expect(stampOf({ kind: 'unread', said: 'no engine answers' }, NOW)).toBeUndefined();
    });

    test('a need of a check says in a few words that it fails, and every other need in the words of the engine', () => {
        // Given - a check the Library titles, one titled here, one nobody titles, and a need that is no check
        const library = libraryOf(TITLED) ?? [];
        const told = [
            'clock-synced is off, and its Machinefile expects on',
            'browser-ready is no, and its Machinefile expects yes',
            'their-own is no, and its Machinefile expects yes',
            'clock-synced is a word of this sentence',
        ].map((text, at) => ({
            id: String(at),
            resolution: { kind: 'place' as const, where: '' },
            sentence: '',
            text,
        }));

        // Then - the title and that it fails, with neither value
        expect(needsNamed(told, library).map((one) => one.text)).toStrictEqual([
            'The clock check fails',
            'The browser check fails',
            'The their-own check fails',
            'clock-synced is a word of this sentence',
        ]);
    });

    test('a check of another name than its plugin is said by the title its plugin gives it', () => {
        // Given - a plugin that ships two checks, one of which the Library titles
        const files = [
            { checks: { 'claude-auth': 'Claude Code sign-in' }, name: '@spwn/job', summary: '' },
        ];
        const kinds = [{ kind: 'plugin', files }];
        const library = libraryOf({ sources: [{ source: 'spwn', kinds }] }) ?? [];

        // Then - the titled one by its title, the other by its short name
        expect(['claude-auth', 'their-own'].map((name) => checkNamed(name, library))).toStrictEqual(
            ['Claude Code sign-in', 'their-own'],
        );
    });

    test('two checks that share a title are told apart by their short names, and by nothing else', () => {
        // Given - two checks of one title, a third of its own, and a job titled as that third
        const files = [
            ['clock-synced', 'Clock check'],
            ['clock-drift', 'Clock check'],
            ['disk-used', 'Disk check'],
        ].map(([name = '', title]) => ({ name: `@spwn/${name}`, summary: '', title }));
        const jobs = [{ name: '@spwn/disk', summary: '', title: 'Disk check' }];
        const kinds = [
            { kind: 'plugin', files },
            { kind: 'machinefile', files: jobs },
        ];
        const library = libraryOf({ sources: [{ source: 'spwn', kinds }] }) ?? [];

        // Then - the short name beside the shared title alone
        expect(
            ['clock-synced', 'clock-drift', 'disk-used'].map((name) => checkNamed(name, library)),
        ).toStrictEqual(['Clock check (clock-synced)', 'Clock check (clock-drift)', 'Disk check']);
    });

    test('a need names its machine once, the name first unless its sentence has it', () => {
        // Given - needs as the engine words them, on a machine called dev
        const said = [
            'Claude is signed out on dev',
            'The browser of dev does not open',
            'dev has no disk left',
            'Start dev again',
            'Claude is signed out',
            'dev-two is not reached',
        ];

        // Then - each names it once
        expect(said.map((one) => needLine(['dev', 'dev'], one))).toStrictEqual([
            'dev: Claude is signed out',
            'dev: The browser does not open',
            'dev has no disk left',
            'Start dev again',
            'dev: Claude is signed out',
            'dev: dev-two is not reached',
        ]);
        expect(needLine(['Studio', 'studio-1'], 'Claude is signed out on studio-1')).toBe(
            'Studio: Claude is signed out',
        );
    });

    test('a need whose failing check says a sign-in is met by that sign-in, and one asked in a terminal keeps its place', () => {
        // Given - two needs of a machine, whose checks say the service each is signed in to
        const where = 'Sign in on the machine with `gh auth login`.';
        const [gh, claude] = [
            ['github-auth', 'gh'],
            ['claude-auth', 'claude'],
        ].map(([name = '', account = '']) => ({
            check: {
                area: 'Settings',
                at: 0,
                check: name,
                fix: { account, verb: 'Sign in' },
                have: 'signed out',
                id: name,
                name,
                state: 'fail' as const,
                want: 'signed in',
            },
            need: {
                id: name,
                machine: 'dev',
                resolution: { kind: 'place' as const, where },
                sentence: '',
                text: `${name} is signed out, and its Machinefile expects signed in`,
            },
        }));
        if (gh === undefined || claude === undefined) {
            throw new Error('two needs');
        }
        const { machine: _here, ...elsewhere } = gh.need;
        const needs = [
            gh.need,
            claude.need,
            { ...gh.need, machine: 'other' },
            { ...elsewhere, from: { mac: 'studio', machine: 'dev' } },
            { ...gh.need, machine: 'signed' },
        ];
        const health = [
            {
                checks: [gh.check, claude.check],
                device: 'mac-mini',
                machine: 'dev',
                machinefile: 'web',
            },
            {
                checks: [{ ...gh.check, state: 'pass' as const }],
                device: 'mac-mini',
                machine: 'signed',
                machinefile: 'web',
            },
        ];

        // Then - the sheet of that service, its command behind it, and no other need changed
        expect(needsNamed(needs, [], health).map((one) => one.resolution)).toStrictEqual([
            {
                call: { inputs: { account: 'gh', on: 'dev' }, name: 'accounts.sign-in' },
                kind: 'act',
                otherwise: where,
                verb: 'Sign in…',
            },
            { kind: 'place', where },
            { kind: 'place', where },
            { kind: 'place', where },
            { kind: 'place', where },
        ]);
    });
});
