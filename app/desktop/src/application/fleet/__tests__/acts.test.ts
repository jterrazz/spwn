import { describe, expect, test } from 'vitest';

import { actOf, WORDED } from '../acts.ts';
import { ENGINE_ACTS } from '../commands.ts';
import type { Device, Machine, MachineMachinefile } from '../model.ts';
import { UNSERVED } from '../read.ts';
import { NB } from '../said.ts';
import type { View } from '../viewed.ts';
import { call, CALLS, engine, unservedFile } from './engine.ts';

const every = (): boolean => true;

function machine(id: string, over: Partial<Machine> = {}): Machine {
    return {
        address: UNSERVED,
        agent: 'ok',
        colour: '--k1',
        cpu: UNSERVED,
        cpus: 8,
        device: 'mac-mini',
        disk: 120,
        diskFree: 49,
        id,
        ip: UNSERVED,
        life: 'kept',
        machinefile: 'webdev',
        memory: 16,
        name: id,
        power: 'running',
        purpose: UNSERVED,
        system: 'linux',
        up: UNSERVED,
        user: 'you and 3 agents',
        ...over,
    };
}

function device(id: string, name: string, machines: readonly Machine[]): Device {
    return {
        address: UNSERVED,
        cpu: UNSERVED,
        cpus: 14,
        disk: 1000,
        diskFree: 140,
        id,
        kept: 9,
        lastSeen: UNSERVED,
        local: true,
        machinefile: 'host',
        machines,
        memory: 64,
        model: 'M4 Pro',
        name,
        purpose: UNSERVED,
        reach: 'ok',
        system: 'macos',
        up: UNSERVED,
        user: 'you',
        version: UNSERVED,
    };
}

const dev = machine('development-linux');
const silent = machine('tmp-desktop1-build', { agent: 'silent', memory: 8 });
const view: View = {
    devices: [
        device('mac-mini', 'Mac mini', [dev, silent]),
        device('mac-mini-old', 'Mac mini (old)', [
            machine('studio-infrastructure', { device: 'mac-mini-old' }),
        ]),
    ],
    library: [],
    now: Date.parse('2026-12-13T10:00:00Z'),
    operations: [],
};

// value: the demo's values a confirmation may only say when its source serves them.
const DEMO = [
    /41/u,
    /38/u,
    /Bun/u,
    /1\.3/u,
    /tmp-bench3/u,
    /macos-sequoia-base/u,
    /7 days/u,
    /\b(?:1000|1500|2000|2400|2500|3000|4000|4400|4500|5100|5800)\b/u,
];

// value: the drift of both followers: Deno to install on one, the programs named to update on the other.
const drifting = (programs: readonly string[]): Readonly<Record<string, MachineMachinefile>> => ({
    'development-linux': {
        ...unservedFile('development-linux'),
        drift: [{ have: '', kind: 'Install', name: 'Deno', want: '2' }],
    },
    'studio-web': {
        ...unservedFile('studio-web'),
        drift: programs.map((name) => ({ have: '1', kind: 'Update', name, want: '2' })),
    },
});

describe('acts', () => {
    test('a stop names its verb and target, says the memory that comes back, and draws the machine going off', () => {
        // Given - the fleet this proof reads
        // When - the stop of development-linux is formed
        const act = actOf(
            { inputs: { names: ['development-linux'] }, name: 'machines.stop' },
            { ...view, usual: () => 2400 },
            every,
        );

        // Then - the demo's words and diagram, the usual length its source says, the command formed by commandOf
        expect([act.title, act.body, act.sentence, act.verb]).toStrictEqual([
            'Stop development-linux?',
            `It shuts down cleanly. Its disk stays; Mac mini gets 16${NB}GB back while it is stopped.`,
            'Its disk stays.',
            'Stop',
        ]);
        expect([act.danger, act.typed, act.usual]).toStrictEqual([false, undefined, 2400]);
        expect(act.command).toStrictEqual({ line: 'spwn machines stop development-linux' });
        expect(act.diagram).toMatchObject({
            after: 'off',
            device: 'mac-mini',
            machine: 'development-linux',
        });
    });

    test("a delete is dangerous and asks the machine's name typed, and lists what it erases", () => {
        // Given - the fleet this proof reads
        // When - the delete is formed
        const act = actOf(
            { inputs: { name: 'development-linux' }, name: 'machines.delete' },
            view,
            every,
        );

        // Then - typed name, danger, consequences
        expect([act.danger, act.typed, act.verb, act.title]).toStrictEqual([
            true,
            'development-linux',
            'Delete',
            'Delete development-linux?',
        ]);
        expect(act.consequences.map(({ text, tone }) => [text, tone])).toStrictEqual([
            ['Used by you and 3 agents', undefined],
            [`Its 120${NB}GB disk is erased`, 'bad'],
        ]);
    });

    test('a restart of a machine that stopped answering says so', () => {
        // Given - the fleet this proof reads
        // When - the restart of the silent machine is formed
        const act = actOf(
            { inputs: { name: 'tmp-desktop1-build' }, name: 'machines.restart' },
            view,
            every,
        );

        // Then - the silent machine's sentence
        expect(act.sentence).toBe('It stopped answering. Nothing on its disk is lost.');
    });

    test('an unlink is blocked while machines run on the device, each line saying how to clear it', () => {
        // Given - the fleet this proof reads
        // When - the unlink of the old Mac mini is formed
        const act = actOf(
            { inputs: { device: 'mac-mini-old' }, name: 'devices.forget' },
            view,
            every,
        );

        // Then - blocked, typed, its line with the way out
        expect([act.blocked, act.typed, act.danger]).toStrictEqual([true, 'mac-mini-old', true]);
        expect(act.consequences[0]).toMatchObject({
            route: 'machine/studio-infrastructure/overview',
            text: 'studio-infrastructure runs here',
            tone: 'warn',
            verb: 'Move or delete it',
        });
        expect(act.command).toStrictEqual({ line: 'spwn devices forget mac-mini-old' });
    });

    test('an act whose call no engine has is still said, and drawn closed on the engine', () => {
        // Given - the fleet this proof reads
        // When - a rebuild is formed on the engine's calls
        const act = actOf(
            { inputs: { name: 'development-linux' }, name: 'machines.rebuild' },
            view,
            (name) => ENGINE_ACTS.has(name),
        );

        // Then - its words stand, its command waits
        expect(act.title).toBe('Rebuild development-linux?');
        expect(act.command).toStrictEqual({ waits: 'not built yet' });
    });

    test('a call no builder knows is still confirmed, by its verb and target', () => {
        // Given - the fleet this proof reads
        // When - an engine's own call is formed
        const act = actOf(
            { inputs: { on: 'web', port: '8080' }, name: 'ports.share' },
            view,
            every,
        );

        // Then - a plain confirmation with its line
        expect([act.title, act.verb, act.danger]).toStrictEqual(['Share on web?', 'Share', false]);
        expect(act.command).toStrictEqual({ line: 'spwn ports share --on web --port 8080' });
    });

    test('every act the table words is said here, in each of its forms', () => {
        // Given - the calls this proof says
        // When - their names are gathered
        const named = new Set(CALLS.map(({ name }) => name));

        // Then - they are exactly the table's
        expect([...named].toSorted()).toStrictEqual([...WORDED].toSorted());
    });

    test('no act says a demo value the engine does not serve, nor a usual length', () => {
        // Given - the fleet as the engine source leaves it
        // When - every act is said on it
        const said = CALLS.map((one) => actOf(one, engine, every));

        // Then - no demo value in any word, and no usual length
        const found = said.flatMap((act) => {
            const words = [act.title, act.verb, act.body, act.sentence]
                .concat(act.consequences.map(({ text }) => text))
                .join(' | ');
            const demo = DEMO.filter((pattern) => pattern.test(words)).map(String);
            return [
                ...demo,
                ...(act.usual === undefined ? [] : [`${act.title} usual ${act.usual}`]),
            ];
        });
        expect(found).toStrictEqual([]);
    });

    test('a free with its sizes unserved names what it deletes, draws a dash, and says no total', () => {
        // Given - the fleet as the engine source leaves it
        // When - the free of the Mac mini is said
        const act = actOf(
            call('storage.free', { device: 'mac-mini', image: 'an-image', leftovers: 'yes' }),
            engine,
            every,
        );

        // Then - a title with no total, a dash for each size
        expect([act.title, act.verb]).toStrictEqual(['Free space on Mac mini?', 'Free space']);
        expect(act.consequences.map(({ text }) => text)).toStrictEqual([
            'an-image, a system image · —',
            'The disks deleted machines left · —',
        ]);
    });

    test('a free with every size served says its total, from the image and the disks left', () => {
        // Given - the fleet with the sizes served
        const served: View = {
            ...engine,
            images: [{ name: 'an-image', size: 20, state: 'here', system: 'macOS', usedBy: [] }],
            leftovers: [
                { device: 'mac-mini', machine: 'old-bench', size: 5 },
                { device: 'elsewhere', machine: 'far-bench', size: 9 },
            ],
        };

        // When - the free of the Mac mini is said
        const act = actOf(
            call('storage.free', { device: 'mac-mini', image: 'an-image', leftovers: 'yes' }),
            served,
            every,
        );

        // Then - the total of what is on this device, each size said
        expect(act.title).toBe(`Free 25${NB}GB on Mac mini?`);
        expect(act.consequences.map(({ text }) => text)).toStrictEqual([
            `an-image, a system image · 20${NB}GB`,
            `The disk left by old-bench · 5${NB}GB`,
        ]);
    });

    test('a Machinefile applied to its followers says the programs their served drift changes', () => {
        // Given - both followers drifting the same way, then differently
        const follow = call('machinefile.apply', { machinefile: 'webdev' });
        const same: View = {
            ...engine,
            machinefiles: {
                ...drifting([]),
                'studio-web': {
                    ...unservedFile('studio-web'),
                    drift: [{ have: '', kind: 'Install', name: 'Deno', want: '2' }],
                },
            },
        };

        // When - the apply is said on each
        const apartView: View = { ...engine, machinefiles: drifting(['Go']) };
        const [alike, apart, unread] = [same, apartView, engine].map((one) =>
            actOf(follow, one, every),
        );

        // Then - one sentence, a line each, and a sentence that names no program
        expect(alike?.body).toBe(
            'Deno 2 is installed on development-linux, studio-web. Nothing else changes.',
        );
        expect(apart?.consequences.map(({ text }) => text)).toStrictEqual([
            'development-linux: 1 change',
            'studio-web: 1 change',
        ]);
        expect(unread?.body).toBe(
            'Each is brought back to this Machinefile: development-linux, studio-web. What was installed by hand stays.',
        );
        expect(alike?.title).toBe('Apply webdev to 2 machines?');
    });

    test('an apply whose plan the engine read says that plan, step by step, and nothing of its own', () => {
        // Given - the engine's fleet, with the plan of development-linux read
        const planned: View = {
            ...engine,
            machinefiles: {
                'development-linux': {
                    ...unservedFile('development-linux'),
                    plan: { digest: '6f5f', steps: ['install bun 1.3', 'set the timezone to UTC'] },
                },
                'studio-web': { ...unservedFile('studio-web'), plan: { digest: '0a', steps: [] } },
            },
        };

        // When - its apply is formed, then the apply of a machine whose plan holds no step
        const act = actOf(call('machinefile.apply', { machines: ['development-linux'] }), planned, every);
        const none = actOf(call('machinefile.apply', { machines: ['studio-web'] }), planned, every);

        // Then - the steps in the engine's words and order, and a plan with no step says so
        expect([act.title, act.verb, act.body]).toStrictEqual([
            'Apply its Machinefile to development-linux?',
            'Apply 2 steps',
            'Spwn runs these steps, and nothing else.',
        ]);
        expect(act.consequences).toStrictEqual([
            { text: 'install bun 1.3' },
            { text: 'set the timezone to UTC' },
        ]);
        expect([none.verb, none.body]).toStrictEqual([
            'Apply',
            'Its plan holds no step: nothing changes.',
        ]);
        expect(act.command).toStrictEqual({ line: 'spwn machinefile apply --on development-linux' });
    });

    test('a Machinefile of the Library applied prints one line per machine that follows it', () => {
        // Given - the engine's fleet, where two machines follow webdev
        // When - its apply is formed on a source that carries every call, then on one that carries no such form
        const act = actOf(call('machinefile.apply', { machinefile: 'webdev' }), engine, every);
        const closed = actOf(
            call('machinefile.apply', { machinefile: 'webdev' }),
            engine,
            (_, asked) => asked.inputs.machines !== undefined,
        );

        // Then - a line per follower; the source is asked of the call as the page formed it
        expect(act.command).toStrictEqual({
            line: 'spwn machinefile apply webdev --on development-linux && spwn machinefile apply webdev --on studio-web',
        });
        expect(closed.command).toStrictEqual({ waits: 'not built yet' });
    });

    test('a setting removed at a machine names the machine, and at a device the device', () => {
        // Given - the engine's fleet
        // When - backups are removed for a machine, for its device, and for every machine
        const titles = ['development-linux', 'mac-mini', 'all'].map(
            (level) => actOf(call('settings.unset', { for: level, name: 'backups' }), engine, every).title,
        );

        // Then - each level by its own name
        expect(titles).toStrictEqual([
            'Remove backups for development-linux?',
            'Remove backups for Mac mini?',
            'Remove backups for All machines?',
        ]);
    });

    test("a call that meets a need is said in its act's own words, and its line fixes the need by its id", () => {
        // Given - the engine's fleet, and the calls two needs read on this Mac carry
        // When - each is formed
        const restart = actOf(
            call('machines.restart', { name: 'development-linux', need: '3f2a9c1e' }),
            engine,
            every,
        );
        const free = actOf(
            call('storage.free', { device: 'development-linux', need: '77aa01bc' }),
            engine,
            every,
        );

        // Then - the act's words, the need's line; a free of caches says caches, never an image or a disk
        expect([restart.title, restart.command]).toStrictEqual([
            'Restart development-linux?',
            { line: 'spwn needs fix 3f2a9c1e' },
        ]);
        expect([free.title, free.verb, free.danger, free.command]).toStrictEqual([
            'Free space on development-linux?',
            'Free space',
            false,
            { line: 'spwn needs fix 77aa01bc' },
        ]);
        expect(free.body).toContain('caches');
    });
});
