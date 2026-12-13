import { describe, expect, test } from 'vitest';

import type { Check, Device, Machine, MachineChecks, Need, Operation } from '../model.ts';
import { UNSERVED } from '../read.ts';
import {
    asOf,
    checkRows,
    deviceState,
    engineName,
    ghostPose,
    healthOf,
    machineState,
    needsOf,
    resolveLevel,
    stampOf,
} from '../rules.ts';
import { NB } from '../said.ts';

// value: noon of a fixed day, read in the clock of the run, and the instants the proofs speak of around it.
const NOW = Date.parse('2026-12-13T14:00:00');
const MINUTE = 60_000;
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

describe('the state word (F1 A)', () => {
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
        expect(words.map(({ key, label, silent, tone }) => [key, label, tone, silent])).toStrictEqual([
            ['running', 'Running', 'ok', true],
            ['stopped', 'Stopped', 'off', false],
            ['silent', 'Not answering', 'warn', false],
            ['away', 'Unreachable · last seen Dec 10', 'off', false],
            ['busy', 'Stopping dev…', 'busy', false],
            ['other', 'Suspended', 'off', false],
        ]);
        expect(machineState(machine({}), away).sub).toBe('its device is unreachable');
    });

    test('a device is Online, Unreachable since it was last seen, or unmeasured when no call says', () => {
        // Given - three devices
        const states = [
            deviceState(device({})),
            deviceState(device({ lastSeen: NOW - 3 * DAY, reach: 'away' })),
            deviceState(device({ reach: UNSERVED })),
        ];

        // Then - each said as the demo says it, the unmeasured one a dash
        expect(states.map(({ label, tone }) => [label, tone])).toStrictEqual([
            ['Online', 'ok'],
            ['Unreachable · last seen Dec 10', 'off'],
            ['—', 'off'],
        ]);
    });
});

describe('the as-of rule', () => {
    test('a value kept says when it was read: seconds under a minute, the hour today, the day before', () => {
        // Then - the stamps of design-system section 4, the day alone at a device's scale (UI-SPEC section 2)
        expect(asOf(NOW - 12_000, NOW, 'block')).toBe(`12${NB}s ago`);
        expect(asOf(NOW - 78 * MINUTE, NOW, 'block')).toBe('as of 12:42');
        expect(asOf(Date.parse('2026-12-09T14:02:00'), NOW, 'block')).toBe('as of Dec 9, 14:02');
        expect(asOf(NOW - 3 * DAY, NOW, 'device')).toBe('as of Dec 10');
    });

    test('a live value carries no stamp; a kept one does; one never read carries none', () => {
        // Then - only the kept read is stamped
        expect(stampOf({ at: NOW - 5 * MINUTE, kept: false, kind: 'read', value: 1 }, NOW)).toBeUndefined();
        expect(stampOf({ at: NOW - 5 * MINUTE, kept: true, kind: 'read', value: 1 }, NOW)).toBe(
            'as of 13:55',
        );
        expect(stampOf({ kind: 'unread', said: 'no engine answers' }, NOW)).toBeUndefined();
    });
});

describe('the counting rule (UI-SPEC section 3, Health)', () => {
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

    test('one cell is one check on one machine, and a machine\'s programs are one cell', () => {
        // When - the rows are counted
        const rows = checkRows(fleet);

        // Then - failing rows first, then by area; the programs one row, failing on dev alone
        expect(
            rows.map((row) => [row.key, [...row.fail], [...row.pass], [...row.unread], [...row.machinefiles]]),
        ).toStrictEqual([
            ['programs', ['dev'], ['web'], ['cluster'], ['Dev', 'Web']],
            ['firewall', ['dev'], ['web'], ['cluster'], ['Dev', 'Web']],
        ]);
        expect(rows[0]?.name).toBe('Programs at their declared version');
    });

    test('can\'t check stays outside the fraction and is said apart', () => {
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
        // Then - the line of a calm fleet
        expect(healthOf([fleet[1] as MachineChecks]).line).toBe('Every check passes');
    });
});

describe('the needs order', () => {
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
});

describe('the ghost pose', () => {
    test('fill while an operation other than a spawn runs, look for a now need, breath for later ones, else sleep', () => {
        // Then - each pose by its rule, a spawn and an ended operation filling nothing
        expect(ghostPose([operation({})], [])).toBe('fill');
        expect(ghostPose([operation({ spawn: true })], [need('a', 'now')])).toBe('look');
        expect(ghostPose([operation({ ended: NOW })], [need('a', 'will')])).toBe('breath');
        expect(ghostPose([], [])).toBe('sleep');
    });

    test('the ghost is named by the engine\'s state, its version and the needs of the now band', () => {
        // Then - the engine line's tooltip
        expect(engineName({ state: 'running', version: '1.0.0-beta.5' }, 3)).toBe(
            'Engine ready · 1.0.0-beta.5 · 3 need you',
        );
        expect(engineName({ state: 'running' }, 1)).toBe('Engine ready · 1 needs you');
        expect(engineName({ state: 'running' }, 0)).toBe('Engine ready');
        expect(engineName({ at: undefined, state: 'absent' }, 0)).toBe('No engine answers');
    });
});

describe('nearest-level resolution (Extensions)', () => {
    const levels = {
        all: 'Tailnet only',
        devices: { old: 'Tailnet only, SSH from the old cluster' },
        machines: { web: 'Port 8080 shared' },
    };

    test('the nearest value wins: the machine, then its device, then all machines', () => {
        // When - three machines are resolved
        const web = resolveLevel(levels, { device: 'mac-mini', id: 'web', isDevice: false }, false);
        const cluster = resolveLevel(levels, { device: 'old', id: 'cluster', isDevice: false }, false);
        const dev = resolveLevel(levels, { device: 'mac-mini', id: 'dev', isDevice: false }, false);

        // Then - each value and where it comes from
        expect([web?.value, web?.from]).toStrictEqual(['Port 8080 shared', 'here']);
        expect([cluster?.value, cluster?.from]).toStrictEqual([
            'Tailnet only, SSH from the old cluster',
            'device',
        ]);
        expect([dev?.value, dev?.from, dev?.chain.length, dev?.winner]).toStrictEqual([
            'Tailnet only',
            'all',
            3,
            0,
        ]);
    });

    test('a device reads its own level as here; an extension of devices alone resolves on no machine', () => {
        // Then - a device's own value is here; a machine has none for a devices-only extension
        expect(resolveLevel(levels, { device: 'old', id: 'old', isDevice: true }, true)?.from).toBe('here');
        expect(resolveLevel(levels, { device: 'old', id: 'cluster', isDevice: false }, true)).toBeUndefined();
        expect(resolveLevel({ devices: {}, machines: {} }, { device: 'a', id: 'b', isDevice: false }, false)).toBeUndefined();
    });
});
