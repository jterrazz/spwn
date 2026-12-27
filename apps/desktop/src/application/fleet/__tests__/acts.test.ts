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
        version: UNSERVED,
    };
}

const dev = machine('domekitchen-linux');
const silent = machine('tmp-desktop7-build', { agent: 'silent', memory: 8 });
const view: View = {
    devices: [
        device('mac-mini', 'Mac mini', [dev, silent]),
        device('mac-mini-old', 'Mac mini (old)', [
            machine('strand-superstructure', { device: 'mac-mini-old' }),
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
    /tmp-bench8/u,
    /macos-sequoia-base/u,
    /7 days/u,
    /\b(?:1000|1500|2000|2400|2500|3000|4000|4400|4500|5100|5800)\b/u,
];

// value: the drift of both followers: Deno to install on one, the programs named to update on the other.
const drifting = (programs: readonly string[]): Readonly<Record<string, MachineMachinefile>> => ({
    'domekitchen-linux': {
        ...unservedFile('domekitchen-linux'),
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
        // When - the stop of domekitchen-linux is formed
        const act = actOf(
            { inputs: { names: ['domekitchen-linux'] }, name: 'machines.stop' },
            { ...view, usual: () => 2400 },
            every,
        );

        // Then - the demo's words and diagram, the usual length its source says, the command formed by commandOf
        expect([act.title, act.body, act.sentence, act.verb]).toStrictEqual([
            'Stop domekitchen-linux?',
            `It shuts down cleanly. Its disk stays; Mac mini gets 16${NB}GB back while it is stopped.`,
            'Its disk stays.',
            'Stop',
        ]);
        expect([act.danger, act.typed, act.usual]).toStrictEqual([false, undefined, 2400]);
        expect(act.command).toStrictEqual({ line: 'spwn-next machines stop domekitchen-linux' });
        expect(act.diagram).toMatchObject({
            after: 'off',
            device: 'mac-mini',
            machine: 'domekitchen-linux',
        });
    });

    test("a delete is dangerous and asks the machine's name typed, and lists what it erases", () => {
        // Given - the fleet this proof reads
        // When - the delete is formed
        const act = actOf(
            { inputs: { name: 'domekitchen-linux' }, name: 'machines.delete' },
            view,
            every,
        );

        // Then - typed name, danger, consequences
        expect([act.danger, act.typed, act.verb, act.title]).toStrictEqual([
            true,
            'domekitchen-linux',
            'Delete',
            'Delete domekitchen-linux?',
        ]);
        expect(act.consequences.map(({ text, tone }) => [text, tone])).toStrictEqual([
            [`Its 120${NB}GB disk is erased`, 'bad'],
        ]);
    });

    test('a restart of a machine that stopped answering says so', () => {
        // Given - the fleet this proof reads
        // When - the restart of the silent machine is formed
        const act = actOf(
            { inputs: { name: 'tmp-desktop7-build' }, name: 'machines.restart' },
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
            route: 'machine/strand-superstructure/overview',
            text: 'strand-superstructure runs here',
            tone: 'warn',
            verb: 'Move or delete it',
        });
        expect(act.command).toStrictEqual({
            line: 'spwn-next devices forget mac-mini-old --confirm mac-mini-old',
        });
    });

    test('an unlink says what ends here: a route alone, or the way in too', () => {
        // Given - the old Mac mini, with no machine, as each kind of device
        const asked = [true, false].map((linked) => {
            const devices = view.devices.map((one) =>
                one.id === 'mac-mini-old' ? { ...one, linked, machines: [] } : one,
            );
            const unlink = { inputs: { device: 'mac-mini-old' }, name: 'devices.forget' };
            return actOf(unlink, { ...view, devices }, every);
        });

        // Then - each half only when it is true, and no line for a setting nobody inherits
        expect(asked.map((act) => act.body)).toStrictEqual([
            'This Mac forgets Mac mini (old). SSH stays as it is.',
            'Mac mini (old) can no longer reach Spwn on this Mac, and this Mac forgets it. SSH stays as it is.',
        ]);
        expect(asked.map((act) => [act.consequences, act.blocked])).toStrictEqual([
            [[], false],
            [[], false],
        ]);
    });

    test('a stale rebuild has no command or typed approval', () => {
        // Given - the fleet this proof reads
        // When - a rebuild is formed on the engine's calls
        const act = actOf(
            { inputs: { machine: 'domekitchen-linux' }, name: 'machines.rebuild' },
            view,
            (name) => ENGINE_ACTS.has(name),
        );

        // Then - it can only explain why it is closed
        expect(act.title).toBe('Rebuild');
        expect(act.typed).toBeUndefined();
        expect(act.blocked).toBe(true);
        expect(act.body).toBe('Not available yet.');
        expect(act.command).toStrictEqual({
            waits: 'Not available yet.',
        });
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
        expect(act.command).toStrictEqual({ line: 'spwn-next ports share --on web --port 8080' });
    });

    test.each([
        ['npm', 'npm'],
        ['gh', 'GitHub'],
        ['github', 'GitHub'],
    ])('a sign-in to %s names %s and what really happens to it', (account, service) => {
        // Given - a service of the store
        const act = actOf(
            { inputs: { account, on: 'domekitchen-linux' }, name: 'accounts.sign-in' },
            view,
            every,
        );

        // Then - its own name, and no browser, vault or service it does not use
        expect(act.title).toBe(`Sign domekitchen-linux in to ${service}?`);
        expect(act.body).toBe(
            `${service}'s own sign-in starts on domekitchen-linux, for that machine only. Spwn shows the page to open, and its code if it has one.`,
        );
    });

    test('a sign-in on this Mac speaks of this Mac', () => {
        // Given - the device itself as the place
        const on = view.devices.find((one) => one.local)?.id ?? '';
        const act = actOf(call('accounts.sign-in', { account: 'gh', on }), view, every);

        // Then - no machine
        expect(act.body).toContain('for this Mac only.');
    });

    test('a service the engine names is said by that name, never by its id', () => {
        // Given - a service of the store this window knows nothing of
        const act = actOf(
            {
                inputs: { account: 'glab', on: 'domekitchen-linux' },
                name: 'accounts.sign-in',
                windowService: 'GitLab',
            },
            view,
            every,
        );

        // Then - its label, while the command keeps the id
        expect(act.title).toBe('Sign domekitchen-linux in to GitLab?');
        expect(act.body).toContain("GitLab's own sign-in starts");
        expect(act.command).toStrictEqual({
            line: 'spwn-next accounts sign-in glab --on domekitchen-linux',
        });
    });

    test('an image update names the image it updates, whatever its system', () => {
        // Given - an image of Linux
        const act = actOf({ inputs: { image: 'ubuntu-26' }, name: 'images.update' }, view, every);

        // Then - never macOS
        expect([act.title, act.body]).toStrictEqual([
            'Update ubuntu-26?',
            'New machines will start from its latest version. No existing machine changes.',
        ]);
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
            'Deno 2 is installed on domekitchen-linux, studio-web. Nothing else changes.',
        );
        expect(apart?.consequences.map(({ text }) => text)).toStrictEqual([
            'domekitchen-linux: 1 change',
            'studio-web: 1 change',
        ]);
        expect(unread?.body).toBe(
            'Each is brought back to this Machinefile: domekitchen-linux, studio-web. What was installed by hand stays.',
        );
        expect(alike?.title).toBe('Apply webdev to 2 machines?');
    });
});
