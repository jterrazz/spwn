import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

import { ENGINE_ACTS } from '../commands.ts';
import { labelSaid, rowWordOf, stepSaid, underwayOf } from '../underway.ts';

// value: the name of a call as the engine writes it.
const RAW = /\b[a-z][a-z-]*\.[a-z][a-z-]*\b/u;

// value: every call the engine answers: those of the command line, as its generated reference lists them, those the
// value: window asks, and one an extension may add tomorrow.
const REFERENCE = readFileSync(
    new URL('../../../../../../docs/reference/commands.md', import.meta.url),
    'utf8',
);
const LISTED = [...REFERENCE.matchAll(/^\| `spwn [^|]+\| `(?<call>[a-z-]+\.[a-z-]+)`/gmu)].flatMap(
    (one) => one.groups?.call ?? [],
);
const CALLS = [...new Set([...LISTED, ...ENGINE_ACTS, 'backups.take'])];

// value: the calls the engine declares as lasting, which are the ones it feeds.
const CONTRACTS = [
    'engine/device/contract/address.ts',
    'machine/image/contract/images.ts',
    'machine/machine/contract/machines.ts',
    'machine/plugin/contract/plugins.ts',
].map((path) => readFileSync(new URL(`../../../../../../core/${path}`, import.meta.url), 'utf8'));
const LASTING = CONTRACTS.flatMap((text) =>
    [
        ...text.matchAll(/lasts: 'operation',\s(?:(?!\n\};)[\s\S])*?\bname: '(?<call>[^']+)'/gu),
    ].flatMap((one) => one.groups?.call ?? []),
);

describe('underway', () => {
    test('an act is said in words whatever call it is, on a machine and on nothing named', () => {
        // Given - each call, as its operation, its row, its label from the engine and the step that waits for it
        const said = CALLS.flatMap((call) => [
            underwayOf(call, 'tour-w1'),
            underwayOf(call, ''),
            rowWordOf(call),
            labelSaid(`${call} tour-w1`),
            stepSaid(`wait for ${call} of tour-w1`),
            stepSaid(`wait for ${call}`),
        ]);

        // Then - there are many, and none shows the name of a call or ends on a preposition
        expect(LISTED.length).toBeGreaterThan(100);
        expect(said.filter((one) => RAW.test(one))).toStrictEqual([]);
        expect(said.filter((one) => /(?: (?:for|from|of|on|to))…?$/u.test(one))).toStrictEqual([]);
    });

    test('an act has words of its own when the engine declares that it lasts', () => {
        // Given - the calls the contracts declare as lasting

        // Then - none is said as work alone
        expect(LASTING).toContain('machines.start');
        expect(LASTING.filter((call) => underwayOf(call, 'x').startsWith('Working'))).toStrictEqual(
            [],
        );
    });

    test('an act reads as a person says it, and a label already in words is left as it is', () => {
        // Given - the labels of a start, of an unknown act, of a make before its claim and of a waiting step

        const said = [
            underwayOf('machines.start', 'tour-w1'),
            underwayOf('machines.create', ''),
            underwayOf('storage.free', ''),
            underwayOf('backups.take', 'web'),
            labelSaid('machines.stop web'),
            labelSaid('Making web.dev'),
            stepSaid('wait for machines.start of web'),
            stepSaid('wait for its disk'),
        ];

        // Then - each is a phrase
        expect(said).toStrictEqual([
            'Starting tour-w1',
            'Making a new machine',
            'Freeing space',
            'Working on web',
            'Stopping web',
            'Making web.dev',
            'Waiting for another act: Starting web',
            'wait for its disk',
        ]);
    });
});
