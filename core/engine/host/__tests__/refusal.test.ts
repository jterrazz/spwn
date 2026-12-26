import { example } from '@spwn/extensions/example';

import { defineConfiguration } from '../../../extension/bind.ts';
import type { Extension } from '../../../extension/extension.ts';
import {
    homeFiles,
    hostFiles,
    keepRunning,
    runAsRoot,
    runOnMachine,
} from '../../../extension/extension.ts';
import { defineKey } from '../../../extension/key.ts';
import { writes } from '../../../extension/vocabulary.ts';
import { wire } from '../../../kernel/schema/schema.ts';
import { grants, listed, refused, validate } from '../host.ts';

function first<T>(list: readonly T[] | undefined): T {
    const [one] = list ?? [];
    if (one === undefined) {
        throw new Error('the specimen declares none of this');
    }
    return one;
}

const specimen = example();
const page = first(specimen.pages);
const everywhere = first(
    specimen.pages?.flatMap((one) => (one.every === undefined ? [] : [one.every])),
);
const unnamed = defineKey({
    name: 'Bad',
    wanted: wire.text(),
    plan: async () => await Promise.resolve([]),
});
const warm = { does: [writes('warm up', ['up']).asRoot()], name: 'warm' };

// value: the extensions the core cannot hold, each the specimen with one declaration changed, and the words of its
// refusal.
const refusals: readonly (readonly [string, Partial<Extension>, string])[] = [
    [
        'a name that is no noun',
        { name: 'Bad' },
        'its name is not lowercase letters, digits and dashes',
    ],
    ['a summary that is no sentence', { summary: 'no stop' }, 'its summary is not one sentence'],
    [
        'a command of another noun',
        {
            commands: [
                {
                    ...first(specimen.calls?.flatMap((call) => call.command ?? [])),
                    call: 'other.read',
                },
            ],
        },
        'is no call named example.<verb>',
    ],
    [
        'a second command for a call that carries its own',
        { commands: [{ ...first(specimen.calls?.flatMap((call) => call.command ?? [])) }] },
        'the call "example.read" is commanded twice',
    ],
    ['a grant of root with no plan', { grants: [runAsRoot] }, 'declares no plan of `Admin`'],
    ['plans with no grant of root', { admin: [warm] }, 'need the grant run-as-root'],
    [
        'a folder of the home that climbs',
        { grants: [runOnMachine, homeFiles], home: ['../x'] },
        'is no clean path below it',
    ],
    [
        'a folder of the home with a part that climbs inside it',
        { grants: [runOnMachine, homeFiles], home: ['a/../b'] },
        'is no clean path below it',
    ],
    [
        'a folder of the home with an empty part',
        { grants: [runOnMachine, homeFiles], home: ['a//b'] },
        'is no clean path below it',
    ],
    ['a folder of the home with no grant', { home: ['cache'] }, 'need the grant home-files'],
    [
        'a kind with no name',
        { kinds: [{ ...first(specimen.kinds), name: 'Bad' }] },
        'has no name or no schema',
    ],
    [
        'a kind that refuses what it ships',
        { kinds: [{ ...first(specimen.kinds), accepts: () => new Error('no') }] },
        'ships an entry it does not accept',
    ],
    ['a key with no grant to run', { grants: [] }, 'needs the grant run-on-machine'],
    ['a key with no name', { keys: [unnamed] }, 'has no name or no plan'],
    ['a page with no id', { pages: [{ ...page, id: 'Bad' }] }, 'has no id or no title'],
    [
        'a page answered by no call',
        { pages: [{ ...page, answers: 'example.none' }] },
        'which is no call of the extension',
    ],
    [
        'a page of blocks and code',
        { pages: [{ ...page, code: 'draw' }] },
        'is blocks and code together',
    ],
    [
        'a page of neither',
        {
            pages: [
                {
                    answers: page.answers,
                    icon: page.icon,
                    id: page.id,
                    order: page.order,
                    pattern: page.pattern,
                    title: page.title,
                },
            ],
        },
        'is neither blocks nor code',
    ],
    [
        'a page of code over every machine',
        {
            pages: [
                {
                    answers: page.answers,
                    code: 'draw',
                    every: everywhere,
                    icon: page.icon,
                    id: page.id,
                    order: page.order,
                    pattern: page.pattern,
                    title: page.title,
                },
            ],
        },
        'is no page of blocks',
    ],
    [
        'a page of code named by no file',
        {
            pages: [
                {
                    answers: page.answers,
                    code: 'Bad Name',
                    icon: page.icon,
                    id: page.id,
                    order: page.order,
                    pattern: page.pattern,
                    title: page.title,
                },
            ],
        },
        'is no name of a file of `display/`',
    ],
    [
        'a page that offers an act that is no call',
        { pages: [{ ...page, acts: ['example.none'] }] },
        'which is no call of the extension',
    ],
    [
        'a page with no place in the tree',
        { pages: [{ ...page, order: 0 }] },
        'says no place in the tree',
    ],
    [
        'a check with no name',
        { checks: [{ ...first(specimen.checks), name: 'Bad' }] },
        'has no name or no read',
    ],
    [
        'a job with no name',
        { jobs: [{ ...first(specimen.jobs), name: 'Bad' }] },
        'has no name or nothing to run',
    ],
    [
        'a job that polls each two seconds',
        { jobs: [{ ...first(specimen.jobs), every: 2 }] },
        'asks to run every 2 s, and the engine wakes for no job sooner than every 60 s',
    ],
    [
        'a job at no number of seconds',
        { jobs: [{ ...first(specimen.jobs), every: Number.NaN }] },
        'asks to run every NaN s',
    ],
    [
        'a job that never comes back',
        { jobs: [{ ...first(specimen.jobs), every: Number.POSITIVE_INFINITY }] },
        'asks to run every Infinity s',
    ],
    [
        'a job that says no reason to wake',
        { jobs: [{ ...first(specimen.jobs), why: ' ' }] },
        'does not say in one line, under `why`, what the Mac is woken for',
    ],
    [
        'a job whose reason is a page',
        { jobs: [{ ...first(specimen.jobs), why: 'one\ntwo' }] },
        'does not say in one line, under `why`',
    ],
    [
        'a job whose act is never cut',
        { jobs: [{ ...first(specimen.jobs), acts: { bound: Number.POSITIVE_INFINITY } }] },
        'acts for at most Infinity s, and the engine holds an act to a bound above 0',
    ],
    [
        'a job whose act is cut as it starts',
        { jobs: [{ ...first(specimen.jobs), acts: { bound: 0 } }] },
        'acts for at most 0 s',
    ],
    [
        'a history that keeps nothing',
        { histories: [{ ...first(specimen.histories), keeps: 0 }] },
        'has no name, or keeps nothing',
    ],
    [
        'a history with no description',
        { histories: [{ ...first(specimen.histories), description: ' ' }] },
        'has no description of one line',
    ],
    [
        'a history declared twice',
        { histories: [first(specimen.histories), first(specimen.histories)] },
        'is declared twice',
    ],
    [
        'an outline that gives more than names',
        { outline: {}, space: 'machine' },
        'it is an outline and gives more than names',
    ],
];

const later: Extension = { name: 'later', space: 'machine', summary: 'An extension to come.' };

const outlines: readonly (readonly [string, NonNullable<Extension['outline']>, string])[] = [
    [
        'an outline call of another noun',
        { calls: ['other.read'] },
        'the call other.read is not named later.<verb>',
    ],
    [
        'an outline name that is no noun',
        { kinds: ['Bad'] },
        'is not lowercase letters, digits and dashes',
    ],
    [
        'an outline page with no place',
        { pages: [{ icon: page.icon, id: 'later', order: 0, title: 'Later' }] },
        'says no place in the tree',
    ],
    [
        'an outline page with no title',
        { pages: [{ icon: page.icon, id: 'later', order: 3, title: '' }] },
        'says no title',
    ],
];

describe('refusal', () => {
    test.each(outlines)(
        '%s is refused as an outline the core cannot hold',
        (_name, outline, said) => {
            // Given - an extension to come, with one declaration of its outline wrong
            const e: Extension = { ...later, outline };

            // When - the core holds it
            const failure = validate(e);

            // Then - it is refused in the words of the declaration at fault
            expect(failure?.message).toContain(said);
        },
    );

    test('an outline that gives names alone, each its own, is held', () => {
        // Given - an extension to come that names a call, a kind and a page
        const e: Extension = {
            ...later,
            outline: {
                calls: ['later.read'],
                kinds: ['note'],
                pages: [{ icon: page.icon, id: 'later', order: 3, title: 'Later' }],
            },
        };

        // Then - the core holds it
        expect(validate(e)).toBeUndefined();
    });

    test('a configuration whose key is no noun is refused', () => {
        // Given - the specimen with a configuration of one key named with a capital
        const configuration = defineConfiguration({
            fields: { word: { default: 'welcome', help: 'a word', json: 'Word', kind: 'text' } },
            summary: 'How the specimen runs.',
        });

        // When - the core holds it
        const failure = validate({ ...specimen, configuration });

        // Then - it is refused by the key
        expect(failure?.message).toContain('configuration');
    });

    test.each(refusals)(
        '%s is refused as an extension the core cannot hold',
        (_name, change, said) => {
            // Given - the specimen with one declaration changed
            const changed: Extension = { ...specimen, ...change };

            // When - the core holds it
            const failure = validate(changed);

            // Then - it is refused, in the words of the declaration at fault
            expect(failure?.mode).toBe(refused);
            expect(failure?.message).toContain(said);
        },
    );

    test('two extensions that give one name, or one place in a space, are refused', () => {
        // Given - the specimen beside a second that repeats a kind, and one that takes its page's place
        const kind = first(specimen.kinds);
        const sameKind: Extension = {
            kinds: [kind],
            name: 'second',
            space: 'machine',
            summary: 'A second.',
        };
        const samePlace: Extension = {
            name: 'third',
            outline: {
                pages: [{ icon: page.icon, id: 'third', order: page.order, title: 'Third' }],
            },
            space: 'machine',
            summary: 'A third.',
        };

        // When - the core holds each pair
        const named = validate(specimen, sameKind);
        const tied = validate(specimen, samePlace);

        // Then - the second of each is refused
        expect(named?.message).toContain('second: the kind greeting is already given by example');
        expect(tied?.message).toContain('two pages of one space never tie');
    });

    test('a configuration key that has the name of a key another extension gives is refused', () => {
        // Given - the specimen, which gives the key example, beside an outline that configures a key of that name
        const knobs: Extension = {
            name: 'knobs',
            outline: { configuration: ['example'] },
            space: 'machine',
            summary: 'An extension to come.',
        };

        // When - the core holds the pair
        const failure = validate(specimen, knobs);

        // Then - the configuration key is refused
        expect(failure?.message).toContain(
            'knobs: the configuration key example has the name of the key example given by example',
        );
    });

    test('the grants the API knows are five, and a grant declared twice is refused as an extension the core cannot hold', () => {
        // Given - the specimen with a grant declared twice
        const e = example();
        const twice = validate({ ...e, grants: [runOnMachine, runOnMachine] });

        // Then - the five grants are the API's, and the repeated one is refused with the mode of the host
        expect(grants).toStrictEqual([runOnMachine, hostFiles, runAsRoot, homeFiles, keepRunning]);
        expect(twice?.mode).toBe(refused);
        expect(twice?.message).toContain('is unknown, or declared twice');
    });

    test('the pages an extension lists are its pages with their icon and place, or the pages of its outline while it is one', () => {
        // Given - the specimen, and an outline that lists one page
        const e = example();
        const outlined: Extension = {
            name: 'later',
            outline: { pages: [{ icon: 'plug', id: 'later', order: 3, title: 'Later' }] },
            space: 'machine',
            summary: 'An extension to come.',
        };

        // When - each is listed
        const given = listed(e);
        const promised = listed(outlined);

        // Then - the first lists what it gives, the second what it promises
        expect(given.map((one) => [one.id, one.order, one.title])).toStrictEqual([
            ['example', 7, 'Example'],
        ]);
        expect(promised.map((one) => one.id)).toStrictEqual(['later']);
    });
});
