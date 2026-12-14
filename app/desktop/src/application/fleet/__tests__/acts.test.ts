import { describe, expect, test } from 'vitest';

import { actOf } from '../acts.ts';
import { ENGINE_ACTS } from '../commands.ts';
import type { Device, Machine } from '../model.ts';
import { UNSERVED } from '../read.ts';
import { NB } from '../said.ts';
import type { View } from '../viewed.ts';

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

describe('acts', () => {
    test('a stop names its verb and target, says the memory that comes back, and draws the machine going off', () => {
        // Given - the fleet this proof reads
        // When - the stop of development-linux is formed
        const act = actOf(
            { inputs: { names: ['development-linux'] }, name: 'machines.stop' },
            view,
            every,
        );

        // Then - the demo's words and diagram, the command formed by commandOf
        expect([act.title, act.body, act.sentence, act.verb]).toStrictEqual([
            'Stop development-linux?',
            `It shuts down cleanly. Its disk stays; Mac mini gets 16${NB}GB back while it is stopped.`,
            'Its disk stays.',
            'Stop',
        ]);
        expect([act.danger, act.typed, act.usual]).toStrictEqual([false, undefined, 2400]);
        expect(act.command).toStrictEqual({ line: 'spwn stop development-linux' });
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
        expect(act.command).toStrictEqual({ line: 'spwn devices unlink mac-mini-old' });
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
});
