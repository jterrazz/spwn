import { describe, expect, test } from 'vitest';

import type { Check, Device, Machine, MachineChecks, Need, Operation } from '../model.ts';
import { UNSERVED } from '../read.ts';
import {
    checkRows,
    deviceState,
    engineName,
    ghostPose,
    healthOf,
    machineState,
    needsOf,
} from '../rules.ts';
import { pinnedToUtc } from './zone.ts';

// value: the proof harness's clock, 2026-12-13 10:00 UTC, and the instants the proofs speak of around it; the hours
// value: are said in UTC, which the suite pins whatever zone the runner is in.
const NOW = Date.parse('2026-12-13T10:00:00Z');
const DAY = 86_400_000;

function machine(over: Partial<Machine>): Machine {
    return {
        address: UNSERVED,
        agent: 'ok',
        colour: UNSERVED,
        cpu: UNSERVED,
        cpus: UNSERVED,
        device: 'mac-mini',
        disk: UNSERVED,
        diskFree: UNSERVED,
        id: 'dev',
        ip: UNSERVED,
        life: 'kept',
        machinefile: UNSERVED,
        memory: UNSERVED,
        name: 'dev',
        power: 'running',
        purpose: UNSERVED,
        system: 'linux',
        up: UNSERVED,
        user: UNSERVED,
        ...over,
    };
}

function device(over: Partial<Device>): Device {
    return {
        address: UNSERVED,
        cpu: UNSERVED,
        cpus: UNSERVED,
        disk: UNSERVED,
        diskFree: UNSERVED,
        id: 'mac-mini',
        kept: UNSERVED,
        lastSeen: UNSERVED,
        local: true,
        machinefile: UNSERVED,
        machines: [],
        memory: UNSERVED,
        model: UNSERVED,
        name: 'Mac mini',
        purpose: UNSERVED,
        reach: 'ok',
        system: 'macos',
        up: UNSERVED,
        user: UNSERVED,
        version: UNSERVED,
        ...over,
    };
}

function check(id: string, state: Check['state'], area = 'Security'): Check {
    return {
        area,
        at: NOW,
        check: 'true',
        fix: { verb: 'Apply' },
        have: 'On',
        id,
        name: id,
        state,
        want: 'On',
    };
}

function need(id: string, band: Need['band']): Need {
    return {
        band,
        id,
        resolution: { kind: 'place', where: 'System Settings' },
        sentence: 's',
        text: 't',
    };
}

function operation(over: Partial<Operation>): Operation {
    return {
        cancellable: false,
        id: '1',
        label: 'Stopping dev…',
        spawn: false,
        started: NOW,
        step: 0,
        stepStarted: NOW,
        steps: [],
        target: 'dev',
        ...over,
    };
}

// value: three machines: one with a failing check and two programs of which one fails, one that passes, one that
// value: cannot be read.
const fleet: readonly MachineChecks[] = [
    {
        checks: [
            check('firewall', 'fail'),
            check('p:git', 'pass', 'Programs'),
            check('p:node', 'fail', 'Programs'),
        ],
        device: 'mac-mini',
        machine: 'dev',
        machinefile: 'Dev',
    },
    {
        checks: [check('firewall', 'pass'), check('p:git', 'pass', 'Programs')],
        device: 'mac-mini',
        machine: 'web',
        machinefile: 'Web',
    },
    {
        checks: [check('firewall', 'unread'), check('p:git', 'unread', 'Programs')],
        device: 'old',
        machine: 'cluster',
        machinefile: 'Web',
    },
];

describe('rules', () => {
    pinnedToUtc();

    test('a running machine is normal and silent; every other state keeps its word and its tone', () => {
        // Given - a reachable device and an unreachable one last seen three days ago
        const home = device({});
        const away = device({ id: 'old', lastSeen: NOW - 3 * DAY, reach: 'away' });

        // When - each machine is read on its device, one with an operation running on it
        const words = [
            machineState(machine({}), home),
            machineState(machine({ power: 'stopped' }), home),
            machineState(machine({ agent: 'silent' }), home),
            machineState(machine({}), away),
            machineState(machine({}), home, operation({})),
            machineState(machine({ power: 'suspended' }), home),
        ];

        // Then - the demo's words, the normal one silent
        expect(
            words.map(({ key, label, silent, tone }) => [key, label, tone, silent]),
        ).toStrictEqual([
            ['running', 'Running', 'ok', true],
            ['stopped', 'Stopped', 'off', false],
            ['silent', 'Not answering', 'warn', false],
            ['away', 'Away since Dec 10', 'off', false],
            ['busy', 'Stopping dev…', 'busy', false],
            ['other', 'Suspended', 'off', false],
        ]);
        expect(machineState(machine({}), away).sub).toContain(
            'is away. Check that it is on, awake and connected to the network, then try again.',
        );
    });

    test('a device is Online, Away since it was last seen, or unmeasured when no call says', () => {
        // Given - three devices
        const states = [
            deviceState(device({})),
            deviceState(device({ lastSeen: NOW - 3 * DAY, reach: 'away' })),
            deviceState(device({ reach: UNSERVED })),
            deviceState(device({ lastSeen: UNSERVED, linked: true, reach: 'away' })),
            deviceState(device({ linked: true, reach: UNSERVED })),
        ];

        // Then - each said as the demo says it, the unmeasured one a dash; a linked Mac says why nothing is known
        expect(states.map(({ label, tone }) => [label, tone])).toStrictEqual([
            ['Online', 'ok'],
            ['Away since Dec 10', 'off'],
            ['—', 'off'],
            ['Not answering', 'off'],
            ['Not checked', 'off'],
        ]);
    });

    test("one cell is one check on one machine, and a machine's programs are one cell", () => {
        // Given - the values this proof names
        // When - the rows are counted
        const rows = checkRows(fleet);

        // Then - failing rows first, then by area; the programs one row, failing on dev alone
        expect(
            rows.map((row) => [
                row.key,
                [...row.fail],
                [...row.pass],
                [...row.unread],
                [...row.machinefiles],
            ]),
        ).toStrictEqual([
            ['programs', ['dev'], ['web'], ['cluster'], ['Dev', 'Web']],
            ['firewall', ['dev'], ['web'], ['cluster'], ['Dev', 'Web']],
        ]);
        expect(rows[0]?.name).toBe('Programs at their declared version');
    });

    test("can't check stays outside the fraction and is said apart", () => {
        // Given - the values this proof names
        // When - the fleet is summed
        const health = healthOf(fleet);

        // Then - 2 of 4 cells pass, 2 fail on one machine, one machine can't be checked
        expect(health).toStrictEqual({
            fail: 2,
            failing: 1,
            line: "2 checks fail on 1 machine · 1 machine can't be checked",
            pass: 2,
            total: 4,
            unchecked: 1,
        });
    });

    test('a fleet where every check passes says so', () => {
        // Given - the values this proof names
        // Then - the line of a calm fleet
        expect(healthOf(fleet.slice(1, 2)).line).toBe('Every check passes');
    });

    test.each(['unread', 'checking'] as const)(
        'one %s check on a machine keeps the rest from being said to all pass',
        (state) => {
            // Given - a machine with one check passing and one with no result
            const [, web] = fleet;
            const [first, ...rest] = web?.checks ?? [];
            if (web === undefined || first === undefined) {
                throw new Error('the fixture holds a machine whose checks pass');
            }
            const partial = [{ ...web, checks: [{ ...first, state }, ...rest] }];

            // Then - the missing result is counted apart, never as passed
            const health = healthOf(partial);
            expect(health.line).toBe('No check fails · 1 check has no result');
            expect([health.pass, health.fail, health.unchecked]).toStrictEqual([1, 0, 0]);
        },
    );

    test('the now band first, then soon and can wait, folded into "and N later"', () => {
        // Given - needs in any order
        const listed = [need('a', 'wait'), need('b', 'now'), need('c', 'will'), need('d', 'now')];

        // When - they are ordered
        const ordered = needsOf(listed);

        // Then - the now band in its order, then the later ones counted
        expect(ordered.now.map(({ id }) => id)).toStrictEqual(['b', 'd']);
        expect(ordered.soon.map(({ id }) => id)).toStrictEqual(['c']);
        expect(ordered.wait.map(({ id }) => id)).toStrictEqual(['a']);
        expect(ordered.later).toBe(2);
    });

    test('fill while an operation other than a spawn runs, look for a now need, breath for later ones, else sleep', () => {
        // Given - the values this proof names
        // Then - each pose by its rule, a spawn and an ended operation filling nothing
        expect([
            ghostPose([operation({})], []),
            ghostPose([operation({ spawn: true })], [need('a', 'now')]),
            ghostPose([operation({ ended: NOW })], [need('a', 'will')]),
            ghostPose([], []),
        ]).toStrictEqual(['fill', 'look', 'breath', 'sleep']);
    });

    test("the ghost is named by the engine's state, its version and the needs of the now band", () => {
        // Given - the values this proof names
        // Then - the engine line's tooltip
        expect(engineName({ state: 'running', version: '1.0.0-beta.5' }, 3)).toBe(
            'Engine ready · 1.0.0-beta.5 · 3 need you',
        );
        expect(engineName({ state: 'running' }, 1)).toBe('Engine ready · 1 needs you');
        expect(engineName({ state: 'running' }, 0)).toBe('Engine ready');
        expect(engineName({ at: undefined, state: 'absent' }, 0)).toBe('No engine answers');
    });
});
