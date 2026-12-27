import { declaredRules, judgedProgram } from '../__setup__/declared/catalogue.ts';
import { declaredFrom } from '../__setup__/declared/declared.ts';
import type { Program } from '../__setup__/declared/declared.ts';
import { added, call, changed, sound } from './__fixtures__/sound.ts';

// value: one way to cross a rule of the declarations: the id of the rule, the crossing in plain words, the sound
// program changed by it, and every line the rule says of it, in its order.
type Fixture = {
    readonly breaks: string;
    readonly program: Program;
    readonly rule: string;
    readonly says: readonly string[];
};

const confirmedFile = 'specs/architecture/__setup__/declared/confirmed.ts';
const pathedFile = 'specs/architecture/__setup__/declared/pathed.ts';

// value: crossings of W-03, then of the marks an act must carry.
const fixturesW03: readonly Fixture[] = [
    {
        breaks: 'a call that deletes and states nothing lost',
        program: changed('machines.delete', { confirm: 'undefined', mark: 'acts' }),
        rule: 'W-03',
        says: [
            'packages/core/machine/machine/contract/machines.ts#remove: the call `machines.delete` destroys and declares no `confirm`: it states what is lost, so the surface asks first',
        ],
    },
    {
        breaks: 'a call that resets and states nothing lost',
        program: added(
            call({
                at: 'packages/core/engine/memory/contract/memory.ts#empty',
                name: 'memory.reset',
            }),
        ),
        rule: 'W-03',
        says: [
            'packages/core/engine/memory/contract/memory.ts#empty: the call `memory.reset` destroys and declares no `confirm`: it states what is lost, so the surface asks first',
        ],
    },
    {
        breaks: 'a call that forgets and confirms nothing',
        program: added(
            call({
                at: 'packages/core/machine/machine/contract/machines.ts#forget',
                confirm: 'object',
                mark: 'confirm',
                name: 'machines.forget',
            }),
        ),
        rule: 'W-03',
        says: [
            "packages/core/machine/machine/contract/machines.ts#forget: the call `machines.forget` declares a `confirm` that is no function of its input: the confirmation is the kernel's, a function that says what is lost",
        ],
    },
    {
        breaks: 'a call whose confirmation answers no kernel action',
        program: added(
            call({
                at: 'packages/core/machine/machine/contract/machines.ts#wipe',
                confirm: 'string',
                mark: 'confirm',
                name: 'machines.wipe',
            }),
        ),
        rule: 'W-03',
        says: [
            "packages/core/machine/machine/contract/machines.ts#wipe: the call `machines.wipe` declares a `confirm` that is no function of its input: the confirmation is the kernel's, a function that says what is lost",
        ],
    },
    {
        breaks: 'a call marked none of the four marks',
        program: changed('machines.start', { mark: '' }),
        rule: 'W-03',
        says: [
            'packages/core/machine/machine/contract/machines.ts#start: the call `machines.start` is marked "", none of acts, confirm, plans, reads: what a call does to a machine is its mark',
        ],
    },
    {
        breaks: 'a call that changes a machine and is marked reads',
        program: changed('machines.start', { mark: 'reads' }),
        rule: 'W-03',
        says: [
            'packages/core/machine/machine/contract/machines.ts#start: the call `machines.start` changes what it is asked on and is marked reads: mark it acts, confirm or plans, or write why it changes nothing in `readsThough`',
        ],
    },
    {
        breaks: 'a written reason for a call that is not marked reads',
        program: changed('library.edit', { mark: 'acts' }),
        rule: 'W-03',
        says: [
            `${confirmedFile}: exempts library.edit, which is no call marked reads whose verb changes: remove its line`,
        ],
    },
];

// value: crossings of L-21, then the place words judged by the input's name, never its help.
const fixturesL21: readonly Fixture[] = [
    {
        breaks: 'a far call that takes a path of this Mac and declares no Here',
        program: changed('machinefile.plan', { here: false }),
        rule: 'L-21',
        says: [
            'packages/core/machine/machinefile/contract/machinefile.ts#planOf: machinefile.plan takes an input marked path and says no `here`: a path of the Mac that answers is judged by its `here`',
        ],
    },
    {
        breaks: 'a call said to name a path of this Mac that is not far',
        program: changed('machines.create', { here: true }),
        rule: 'L-21',
        says: [
            'packages/core/machine/machine/contract/machines.ts#create: says machines.create names a path of the Mac that answers, and it is not far: only a far call is refused a path',
        ],
    },
    {
        breaks: "an extension's far call that takes a folder and no written reason",
        program: changed('accounts.list', { inputs: { folder: { path: false } } }),
        rule: 'L-21',
        says: [
            'packages/extensions/machines/accounts/contract/signins.ts#list: accounts.list is reached from a paired Mac and takes a place of the Mac that answers: mark the input `path` and declare `here`, or write why it is none in `notAPlace`',
        ],
    },
    {
        breaks: 'a written reason for a call that is not far',
        program: changed('ports.declare', { far: false }),
        rule: 'L-21',
        says: [
            `${pathedFile}: exempts ports.declare, which is no far call that takes a place: remove its line`,
        ],
    },
    {
        breaks: "an extension's call made far by its command alone, whose command takes a folder",
        program: {
            ...sound(),
            calls: [
                ...sound().calls,
                ...declaredFrom(
                    [
                        {
                            exported: {
                                sweep: {
                                    answers: {},
                                    errors: [],
                                    inputs: { all: { how: 'flag' } },
                                    mark: 'plans',
                                    name: 'survey.sweep',
                                },
                            },
                            file: 'packages/extensions/machines/survey/contract/survey.ts',
                        },
                    ],
                    [
                        {
                            calls: [
                                Object.assign(() => undefined, {
                                    command: {
                                        call: 'survey.sweep',
                                        far: true,
                                        inputs: [{ as: 'option', name: 'folder' }],
                                    },
                                }),
                            ],
                            name: 'survey',
                        },
                    ],
                ),
            ],
        },
        rule: 'L-21',
        says: [
            'packages/extensions/machines/survey/contract/survey.ts#sweep: survey.sweep is reached from a paired Mac and takes a place of the Mac that answers: mark the input `path` and declare `here`, or write why it is none in `notAPlace`',
        ],
    },
    {
        breaks: 'a far call whose input takes a URL, though its name is no place word',
        program: changed('accounts.list', {
            inputs: { address: { path: false, takes: 'url' } },
        }),
        rule: 'L-21',
        says: [
            'packages/extensions/machines/accounts/contract/signins.ts#list: accounts.list is reached from a paired Mac and takes a place of the Mac that answers: mark the input `path` and declare `here`, or write why it is none in `notAPlace`',
        ],
    },
    {
        breaks: 'a far call whose input takes a path, though its name is no place word',
        program: changed('accounts.list', {
            inputs: { address: { path: false, takes: 'path' } },
        }),
        rule: 'L-21',
        says: [
            'packages/extensions/machines/accounts/contract/signins.ts#list: accounts.list is reached from a paired Mac and takes a place of the Mac that answers: mark the input `path` and declare `here`, or write why it is none in `notAPlace`',
        ],
    },
    {
        breaks: "an extension's call made far by a command its extension lists, whose command takes a folder",
        program: {
            ...sound(),
            calls: [
                ...sound().calls,
                ...declaredFrom(
                    [
                        {
                            exported: {
                                sweep: {
                                    answers: {},
                                    errors: [],
                                    inputs: { all: { how: 'flag' } },
                                    mark: 'plans',
                                    name: 'survey.sweep',
                                },
                            },
                            file: 'packages/extensions/machines/survey/contract/survey.ts',
                        },
                    ],
                    [
                        {
                            calls: [],
                            commands: [
                                {
                                    call: 'survey.sweep',
                                    far: true,
                                    inputs: [{ as: 'option', name: 'folder' }],
                                },
                            ],
                            name: 'survey',
                        },
                    ],
                ),
            ],
        },
        rule: 'L-21',
        says: [
            'packages/extensions/machines/survey/contract/survey.ts#sweep: survey.sweep is reached from a paired Mac and takes a place of the Mac that answers: mark the input `path` and declare `here`, or write why it is none in `notAPlace`',
        ],
    },
    {
        breaks: 'a far call whose input names one of a list of places',
        program: changed('accounts.list', {
            inputs: { name: { of: 'workspaces', path: false } },
        }),
        rule: 'L-21',
        says: [
            'packages/extensions/machines/accounts/contract/signins.ts#list: accounts.list is reached from a paired Mac and takes a place of the Mac that answers: mark the input `path` and declare `here`, or write why it is none in `notAPlace`',
        ],
    },
    {
        breaks: 'a far call whose input is a mount, a place word no help has to say',
        program: changed('machines.start', {
            inputs: { mount: { path: false }, name: { path: false } },
        }),
        rule: 'L-21',
        says: [
            'packages/core/machine/machine/contract/machines.ts#start: machines.start is reached from a paired Mac and takes a place of the Mac that answers: mark the input `path` and declare `here`, or write why it is none in `notAPlace`',
        ],
    },
];

const plannedFile = 'specs/architecture/__setup__/declared/planned.ts';

const fixturesW05: readonly Fixture[] = [
    {
        breaks: 'a call that destroys, asks its word and answers no plan',
        program: changed('machines.delete', { mark: 'confirm' }),
        rule: 'W-05',
        says: [
            'packages/core/machine/machine/contract/machines.ts#remove: the call `machines.delete` changes something and answers no plan: mark it plans and bind it with its plan, or write why its command says enough in `unplanned`',
        ],
    },
    {
        breaks: 'a call that acts with no word and no plan',
        program: changed('machines.start', { mark: 'acts' }),
        rule: 'W-05',
        says: [
            'packages/core/machine/machine/contract/machines.ts#start: the call `machines.start` changes something and answers no plan: mark it plans and bind it with its plan, or write why its command says enough in `unplanned`',
        ],
    },
    {
        breaks: 'a written reason for a call that answers its plan',
        program: changed('ports.declare', { mark: 'plans' }),
        rule: 'W-05',
        says: [
            `${plannedFile}: exempts ports.declare, which is no call that changes something with no plan: remove its line`,
        ],
    },
];

const fixtures = [...fixturesW03, ...fixturesL21, ...fixturesW05];

describe('declarations', () => {
    test('the sound program is refused by no rule of the declarations', () => {
        // Given - the smallest program that keeps every rule
        const program = sound();

        // Then - no rule says anything of it
        expect(judgedProgram(declaredRules, program)).toStrictEqual({});
    });

    test('every rule of the declarations has a fixture, and every fixture a rule', () => {
        // Given - the ids the catalogue holds and the ids the fixtures name
        const held = declaredRules.map((rule) => rule.id);
        const named = [...new Set(fixtures.map((fixture) => fixture.rule))];

        // Then - each id is on both sides, and no rule is crossed twice the same way
        expect(named.toSorted()).toStrictEqual(held.toSorted());
        expect(new Set(fixtures.map((fixture) => `${fixture.rule} ${fixture.breaks}`)).size).toBe(
            fixtures.length,
        );
    });

    test.each(fixtures.map((fixture) => [`${fixture.rule}, ${fixture.breaks}`, fixture] as const))(
        '%s',
        (_, fixture) => {
            // Given - the sound program with the one thing the fixture breaks

            // Then - the rule it crosses says exactly what the fixture keeps
            expect(judgedProgram(declaredRules, fixture.program)[fixture.rule] ?? []).toStrictEqual(
                fixture.says,
            );
        },
    );
});
