import { machineSpace, runAsRoot, runOnMachine } from '../../../../../extension/extension.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { defineKey, Key } from '../../../../../extension/key.ts';
import { writes, writesUnknown } from '../../../../../extension/vocabulary.ts';
import type { Step } from '../../../../../extension/vocabulary.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { Effect } from '../../../../../plugin/plugin.ts';
import { noMachine } from '../../../../host/host.ts';
import {
    lift,
    lifter,
    named,
    portOf,
    raise,
    refusedOf,
    rootCore,
} from '../../../__tests__/engine/root/lifter.ts';
import type { Heard, Reach } from '../../../__tests__/engine/root/lifter.ts';
import { over } from '../../../composition.ts';
import type { Given } from '../../../composition.ts';

// value: a step of each kind, by its name: one that claims root, two that reach root by themselves, by a path or by a
// name, and one that runs as the user.
function stepsOfEachKind(): Readonly<Record<string, Step>> {
    return {
        ask: writes('ask for the rights', ['osascript', '-e', 'beep']),
        claim: writes('install git as root', ['apt-get', 'install', 'git']).asRoot(),
        plain: writes('say hello', ['echo', 'hello']),
        sudo: writes('reboot', ['/usr/bin/sudo', 'reboot']),
    };
}

// value: a part of the proofs whose key plans the step its document names: one that claims root, one that reaches
// root by itself, or one that runs as the user.
function climber(): Extension {
    const steps = stepsOfEachKind();
    return {
        grants: [runOnMachine],
        keys: [
            defineKey({
                name: 'climb',
                wanted: wire.text(),
                plan: async (_context, _machine, wanted) => {
                    const step = steps[wanted];
                    return await Promise.resolve(step === undefined ? [] : [step]);
                },
            }),
        ],
        name: 'climber',
        space: machineSpace,
        summary: 'A part of the proofs that plans a step of each kind.',
    };
}

// value: a part of the proofs whose key takes back, and moves, by the step its item or its document names.
function dropper(): Extension {
    const steps = stepsOfEachKind();
    const of = (name: string): readonly Step[] => {
        const step = steps[name];
        return step === undefined ? [] : [step];
    };
    return {
        grants: [runOnMachine],
        keys: [
            new Key({
                items: () => ['sudo', 'claim', 'plain'],
                name: 'drop',
                plan: async () => await Promise.resolve([]),
                remove: async (_context, _machine, items) =>
                    await Promise.resolve(items.map((item) => ({ item, steps: of(item) }))),
                update: async (_context, _machine, wanted) =>
                    await Promise.resolve(of(wanted.replaceAll('"', ''))),
            }),
        ],
        name: 'dropper',
        space: machineSpace,
        summary: 'A part of the proofs that takes back and moves a step of each kind.',
    };
}

// value: what the engine hands the parts of its spaces, composed over the climber and the dropper, one machine `dev`
// Spwn made, and the effects handed.
function handed(...effects: readonly Effect[]): Given {
    let given: Given | undefined;
    over(
        { effects, started: { pid: 0, since: '', socket: '' } },
        {
            fleet: () => ({
                locate: async (_context, name) => {
                    if (name !== 'dev') {
                        throw noMachine.of(name);
                    }
                    return await Promise.resolve(name);
                },
                made: async (_context, name) => await Promise.resolve(name === 'dev'),
                names: async () => await Promise.resolve(['dev']),
            }),
            parts: (from) => {
                given = from;
                return [];
            },
        },
        climber(),
        dropper(),
    );
    if (given === undefined) {
        throw new Error('the engine handed its spaces nothing');
    }
    return given;
}

async function messageOf(done: Promise<unknown>): Promise<string> {
    try {
        await done;
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

// value: what the removal of one item on dev answered: the refusal, or nothing.
async function removed(key: Key | undefined, item: string): Promise<string> {
    const remove = key?.remove;
    return remove === undefined
        ? 'no removal'
        : await messageOf(remove(background(), named('dev'), [item]));
}

// value: what the update to one document on dev answered: the refusal, or nothing.
async function updated(key: Key | undefined, document: string): Promise<string> {
    const update = key?.update;
    return update === undefined
        ? 'no update'
        : await messageOf(update(background(), named('dev'), JSON.stringify(document)));
}

function thrownBy(act: () => unknown): string {
    try {
        act();
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

// value: parts whose plans of root are wrong: plans without the grant, the grant with none, a program that reaches
// root by itself by its name or its path, a plan named twice or that does nothing, and a step that claims no root.
function wrongParts(): readonly Extension[] {
    const granted = [runAsRoot];
    const unclaimed = raise('raise', 'pmset');
    unclaimed.undo = [writes('lower it', ['pmset', '-a', '0'])];
    return [
        lifter([], [raise('raise', 'pmset')]),
        lifter(granted, []),
        lifter(granted, [raise('raise', 'sudo')]),
        lifter(granted, [raise('raise', 'osascript')]),
        lifter(granted, [raise('raise', '/usr/bin/pmset')]),
        lifter(granted, [raise('raise', 'pmset'), raise('raise', 'pmset')]),
        lifter(granted, [{ does: [], name: 'raise', undo: [] }]),
        lifter(granted, [unclaimed]),
    ];
}

const raised = [
    'asked: raise it (pmset -a 1)',
    'asked: lower it (pmset -a 0)',
    'root: pmset -a 1',
    'root: pmset -a 0',
    'ended',
];

describe('root', () => {
    test('testAStepThatClaimsRootWithoutAManifestThatNeedsItIsRefused', async () => {
        // Given - the key the engine gives for the climber
        const climb = handed().keys.find((key) => key.name === 'climb');
        if (climb?.plan === undefined) {
            throw new Error('the engine gives no key `climb`');
        }

        // When - each step is planned on dev
        const said = await Promise.all(
            ['claim', 'sudo', 'ask', 'plain'].map(async (wanted) => {
                try {
                    const steps = await climb.plan?.(background(), named('dev'), `"${wanted}"`);
                    return `${String(steps?.length)} steps`;
                } catch (error) {
                    return error instanceof Error ? error.message : String(error);
                }
            }),
        );

        // Then - a step that claims root, or reaches it by its name or its path, is refused; one as the user is planned
        expect(said).toStrictEqual([
            'system.not-admin: install git as root',
            'system.escalates: reboot',
            'system.escalates: ask for the rights',
            '1 steps',
        ]);
    });

    test('testThePartsReadWhetherSpwnMadeAMachineFromTheFleet', async () => {
        // Given - what the engine hands the parts of its spaces
        const given = handed();

        // When - each machine is asked of
        const made = await Promise.all(
            ['dev', 'byhand'].map(async (name) => await given.made(background(), name)),
        );

        // Then - the fleet's word, as it said it
        expect(made).toStrictEqual([true, false]);
    });

    test('testAnEffectThatClaimsRootIsRefused', () => {
        // Given - an effect whose values climb to root, or cannot say their writes, and whose undo runs as the user
        const plain = writes('say hello', ['echo', 'hello']);
        const set = (value: string): readonly Step[] => {
            if (value === 'up') {
                return [writes('run as root', ['/usr/bin/doas', 'reboot'])];
            }
            if (value === 'blind') {
                return [writesUnknown('run a script', ['bash', '-c', 'true'], 'a script')];
            }
            return [plain];
        };
        const climbing = new Effect({ name: 'climbing', set, summary: 'Climbs.', undo: [plain] });
        const [effect] = handed(climbing).effects;

        // When - each value is set, and an effect whose undo claims root is composed
        const up = thrownBy(() => effect?.set?.('up'));
        const down = effect?.set?.('down').length;
        const blind = thrownBy(() => effect?.set?.('blind'));
        const claimed = new Effect({
            name: 'climbing',
            set,
            summary: 'Climbs.',
            undo: [
                writes('take it back as root', ['rm', '/etc/climbing'], '/etc/climbing').asRoot(),
            ],
        });
        const composed = thrownBy(() => handed(claimed));

        // Then - a value that reaches root, or cannot say its writes, is refused; an undo that claims root refuses all
        expect([
            up,
            down,
            blind.includes('the effect climbing, step 1: it cannot say what it writes (a script)'),
            composed.includes('system.not-admin: take it back as root'),
        ]).toStrictEqual(['system.escalates: run as root', 1, true, true]);
    });

    test('testAnExtensionsKeyThatCarriesItsOwnStepsIsRefused', () => {
        // Given - the climber, whose one key carries out its own steps
        const carrier: Extension = {
            ...climber(),
            keys: [
                defineKey({
                    name: 'carry',
                    wanted: wire.text(),
                    prepare: async () => await Promise.resolve({ removes: [], steps: [] }),
                    items: (document) => [document],
                }),
            ],
        };

        // When - the program is composed over it
        const composing = thrownBy(() =>
            over({ started: { pid: 0, since: '', socket: '' } }, {}, carrier),
        );

        // Then - only a brick of the core carries out its own steps
        expect(composing).toContain(
            'the key carry of climber carries out its own steps, which only a brick of the core does',
        );
    });

    test('testAnExtensionAsksTheEngineForThePlansOfRootItDeclares', async () => {
        // Given - a port of root that writes what it hears
        const heard: Heard = { asked: 0, said: [] };
        const reach: Reach = async () => await Promise.resolve(portOf(heard));
        const granted = [runAsRoot];

        // When - a declared plan is asked
        const [declared, composed] = await lift(
            reach,
            lifter(granted, [raise('raise', 'pmset')]),
            'raise',
        );

        // Then - the port is asked once with every step, runs them, and ends
        expect([declared, composed, heard.asked, heard.said]).toStrictEqual([
            '',
            undefined,
            1,
            raised,
        ]);

        // When - a plan it does not declare, with no port, and with no grant
        heard.said = [];
        heard.asked = 0;
        const [undeclared] = await lift(reach, lifter(granted, [raise('raise', 'pmset')]), 'other');
        const [portless] = await lift(
            undefined,
            lifter(granted, [raise('raise', 'pmset')]),
            'raise',
        );
        const [ungranted] = await lift(reach, lifter([], []), 'raise');

        // Then - each is refused, and the port is asked nothing
        expect([
            undeclared.endsWith('extension.not-granted: lifter: the admin plan other'),
            portless.endsWith('system.root-refused: dev'),
            ungranted.endsWith('extension.not-granted: lifter: run-as-root'),
            heard.asked,
        ]).toStrictEqual([true, true, true, 0]);

        // When - parts whose plans are wrong are composed
        const wrong = wrongParts();
        const refusals = await Promise.all(
            wrong.map(async (part) => {
                const [, composing] = await lift(reach, part, 'raise');
                return composing instanceof Error ? composing.message : '';
            }),
        );

        // Then - each is refused before anything runs
        expect(refusals.map((one) => one.startsWith('extension.refused: lifter: '))).toStrictEqual(
            wrong.map(() => true),
        );
    });

    test('testAPlanChangedAfterTheProgramIsComposedRunsAsItWasChecked', async () => {
        // Given - the program composed over a part whose plan it checked
        const heard: Heard = { asked: 0, said: [] };
        const reach: Reach = async () => await Promise.resolve(portOf(heard));
        const plans = [raise('raise', 'pmset')];
        const core = rootCore(reach, lifter([runAsRoot], plans));

        // When - a step is swapped for one that reaches root by itself, then the plan is replaced whole
        const [first] = plans;
        if (first === undefined) {
            throw new Error('no plan');
        }
        first.does[0] = writes('raise it', ['sudo', 'sh', '-c', 'id']).asRoot();
        first.undo.splice(0, 1, writes('lower it', ['osascript', '-e', 'beep']).asRoot());
        const swapped = await refusedOf(core, 'lifter', 'lift', '--on', 'dev', 'raise');
        const afterSwap = [...heard.said];
        heard.said = [];
        plans[0] = raise('raise', 'doas');
        const replaced = await refusedOf(core, 'lifter', 'lift', '--on', 'dev', 'raise');

        // Then - the port is asked and runs the plan as it was checked, each time
        expect([swapped, afterSwap, replaced, heard.said]).toStrictEqual(['', raised, '', raised]);
    });

    test('testAPlanOfRootAskedAsTheEngineOpensRunsThroughTheEngine', async () => {
        // Given - the program composed over a part that asks for its plan `lower` as the engine opens
        const heard: Heard = { asked: 0, said: [] };
        const reach: Reach = async () => await Promise.resolve(portOf(heard));
        const machines: string[] = [];
        const core = rootCore(
            reach,
            lifter([runAsRoot], [raise('lower', 'pmset')], { opened: machines }),
        );

        // When - the engine opens
        const opened = await messageOf(core.open(background()));

        // Then - the part opened on This Mac, and the plan reached the one port once, through the engine, ran and ended
        expect([opened, machines, heard.asked, heard.said]).toStrictEqual([
            '',
            ['This Mac'],
            1,
            raised,
        ]);
    });

    test('a removal or an update a key plans runs as the user: one that reaches root by itself or claims it is refused', async () => {
        // Given - the key the engine gives for a part whose removals and updates name a step of each kind
        const drop = handed().keys.find((key) => key.name === 'drop');
        const kinds = ['sudo', 'claim', 'plain'];

        // When - each removal and each update is asked on dev
        const removals = await Promise.all(kinds.map(async (kind) => await removed(drop, kind)));
        const updates = await Promise.all(kinds.map(async (kind) => await updated(drop, kind)));
        const said = [...removals, ...updates];

        // Then - a step that reaches root by itself or claims it is refused, in removals and updates alike
        expect(said).toStrictEqual([
            'system.escalates: reboot',
            'system.not-admin: install git as root',
            '',
            'system.escalates: reboot',
            'system.not-admin: install git as root',
            '',
        ]);
    });
});
