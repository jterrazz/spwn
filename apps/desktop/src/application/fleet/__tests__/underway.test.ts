import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

import { actOf } from '../acts.ts';
import { ENGINE_ACTS } from '../commands.ts';
import type { Operation } from '../model.ts';
import { actNamed, labelSaid, rowSaid, rowWordOf, stepSaid, underwayOf } from '../underway.ts';
import { call as callOf, engine } from './engine.ts';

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
].map((path) =>
    readFileSync(new URL(`../../../../../../packages/core/${path}`, import.meta.url), 'utf8'),
);
const LASTING = CONTRACTS.flatMap((text) =>
    [
        ...text.matchAll(/lasts: 'operation',\s(?:(?!\n\};)[\s\S])*?\bname: '(?<call>[^']+)'/gu),
    ].flatMap((one) => one.groups?.call ?? []),
);

const renamed = (id: string): string => (id === 'books' ? 'Studio Box' : id);

// value: whether each of these says, in both its sentences, that a sign-in ends with it.
const endsThere = (operations: readonly Operation[]) =>
    [
        callOf('machines.stop', { names: ['domekitchen-linux'] }),
        callOf('machines.restart', { name: 'domekitchen-linux' }),
        callOf('machines.stop', { names: ['studio-web'] }),
    ].map((one) => {
        const act = actOf(one, { ...engine, operations }, () => true);
        return [act.sentence, act.body].map((words) =>
            words?.endsWith('The sign-in under way ends with it.'),
        );
    });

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

    test('a row says the act without the name it already shows', () => {
        // Given - acts on a renamed machine, one with a preposition, and a label that names nothing of the row
        const named = ['Kitchen', 'tour-w1'];
        const said = [
            'Starting Kitchen',
            'Restarting tour-w1…',
            'Copying files on Kitchen',
            'Deleting web Kitchenette',
        ].map((label) => rowSaid(label, named));

        // Then - only the name of the row goes, with what joined it
        expect(said).toStrictEqual([
            'Starting…',
            'Restarting…',
            'Copying files…',
            'Deleting web Kitchenette…',
        ]);
    });

    test('an act on a renamed machine says its name, and any other says what it said', () => {
        // Given - a machine renamed Studio Box, and acts on it, on another and on nothing named
        const said = ['Starting books', 'Starting books…', 'Making notebooks', 'Working'];

        // Then - only its own id gives way
        expect(said.map((label) => actNamed(label, renamed))).toStrictEqual([
            'Starting Studio Box',
            'Starting Studio Box…',
            'Making notebooks',
            'Working',
        ]);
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
            stepSaid('wait for another act: Fetching macos'),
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
            'Waiting for another act: Fetching macos',
            'wait for its disk',
        ]);
    });

    test('a stop and a restart say that a sign-in waiting there ends with them, and an ended one is not said', () => {
        // Given - a sign-in of one machine that waits at its page, then the same one ended
        const waits = {
            cancellable: true,
            id: 'o1',
            label: 'Signing in',
            shown: { address: 'https://github.com/login/device' },
            spawn: false,
            started: 0,
            step: 0,
            stepStarted: 0,
            steps: [],
            target: 'domekitchen-linux',
        };

        // Then - both sentences of both acts, for that machine alone and while it waits
        expect(endsThere([waits])).toStrictEqual([
            [true, true],
            [true, true],
            [false, false],
        ]);
        expect(endsThere([{ ...waits, ended: 1 }]).flat()).not.toContain(true);
    });
});
