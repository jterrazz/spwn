import { describe, expect, test } from 'vitest';

import type { Fleet } from '../../../../application/fleet/gateway.ts';
import type { Device, Machine } from '../../../../application/fleet/model.ts';
import type { Follow, Read } from '../../../../application/fleet/read.ts';
import { isUnserved, servedOf } from '../../../../application/fleet/read.ts';
import { checkRows, healthOf, machineState, resolveLevel } from '../../../../application/fleet/rules.ts';
import { fixtureFleet } from '../fleet.ts';
import { FIXED_NOW } from '../state.ts';
import { DEMO } from './demo.values.ts';

// value: a clock that moves only when a proof moves it, with what waits on it.
function clock(): { readonly after: (ms: number, then: () => void) => () => void; readonly now: () => Date; readonly pass: (ms: number) => void } {
    let at = FIXED_NOW;
    let waits: { at: number; then: () => void }[] = [];
    return {
        after: (ms, then) => {
            const wait = { at: at + ms, then };
            waits.push(wait);
            return () => {
                waits = waits.filter((one) => one !== wait);
            };
        },
        now: () => new Date(at),
        pass: (ms) => {
            const end = at + ms;
            for (;;) {
                const next = waits.filter((one) => one.at <= end).toSorted((a, b) => a.at - b.at)[0];
                if (next === undefined) {
                    break;
                }
                waits = waits.filter((one) => one !== next);
                at = next.at;
                next.then();
            }
            at = end;
        },
    };
}

// value: the last value a read told, once the source answered.
function latest<T>(follow: Follow<T>): { readonly stop: () => void; readonly value: () => T } {
    let last: Read<T> = { kind: 'waiting' };
    const stop = follow((read) => {
        last = read;
    });
    return {
        stop,
        value: () => {
            if (last.kind !== 'read') {
                throw new Error(`no value read: ${last.kind}`);
            }
            return last.value;
        },
    };
}

function value<T>(follow: Follow<T>): T {
    const read = latest(follow);
    read.stop();
    return read.value();
}

function machinesOf(devices: readonly Device[]): readonly Machine[] {
    return devices.flatMap((one) => servedOf(one.machines) ?? []);
}

type DemoMachine = (typeof DEMO.M)[keyof typeof DEMO.M];

describe('the fixture equals the demo, value for value', () => {
    const fleet: Fleet = fixtureFleet({ timer: clock() });

    test('the devices and their machines, in the demo\'s order, with every fact of data.js', () => {
        // When - the devices are read
        const devices = value(fleet.devices);

        // Then - each device and machine carries the demo's values
        const demo = DEMO.M as Readonly<Record<string, DemoMachine>>;
        expect(devices.map(({ id }) => id)).toStrictEqual(['mac-mini', 'macbook-pro', 'mac-mini-old']);
        for (const one of devices) {
            const raw = demo[one.id] as Record<string, unknown>;
            expect([one.name, one.model, one.cpus, one.memory, one.kept, one.disk, one.version, one.local]).toStrictEqual([
                raw.name,
                raw.model,
                raw.cpus,
                raw.mem,
                raw.sysmem,
                raw.disk,
                raw.ver,
                raw.local === 1,
            ]);
            expect(servedOf(one.reach)).toBe(raw.reach);
            expect(servedOf(one.diskFree) ?? null).toBe((DEMO.disk as Record<string, null | number>)[one.id]);
        }
        for (const one of machinesOf(devices)) {
            const raw = demo[one.id] as Record<string, unknown>;
            expect([one.device, one.system, one.life, one.power, one.agent, one.memory, one.cpus, one.disk, one.colour, one.cpu, one.machinefile, one.user, one.address, one.ip, one.purpose]).toStrictEqual([
                raw.host,
                raw.sys,
                raw.life,
                raw.vm,
                raw.agent,
                raw.mem,
                raw.cpus,
                raw.disk,
                raw.color,
                raw.cpu,
                raw.mf,
                raw.user,
                raw.addr,
                raw.ip,
                raw.purpose,
            ]);
            expect(servedOf(one.up) ?? null).toBe(raw.up);
            expect(servedOf(one.diskFree)).toBe((DEMO.disk as Record<string, number>)[one.id]);
        }
        expect(machinesOf(devices).map(({ id }) => id)).toStrictEqual(
            Object.keys(DEMO.M).filter((id) => (demo[id] as Record<string, unknown>).kind === 'vm'),
        );
    });

    test('each state word is the demo\'s', () => {
        // When - every machine's state is read on its device
        const devices = value(fleet.devices);
        const words = Object.fromEntries(
            machinesOf(devices).map((one) => {
                const on = devices.find(({ id }) => id === one.device) as Device;
                const { key, label, tone, ...rest } = machineState(one, on);
                return [one.id, { k: key, label, tone, ...('sub' in rest && rest.sub !== undefined ? { sub: rest.sub } : {}) }];
            }),
        );

        // Then - the demo's st() of each
        const demo = DEMO.st as Record<string, unknown>;
        expect(words).toStrictEqual(Object.fromEntries(Object.keys(words).map((id) => [id, demo[id]])));
    });

    test('the needs, in the demo\'s order, with their bands, words and verbs', () => {
        // When - the needs are read
        const needs = value(fleet.needs);

        // Then - each as the demo's needs() says it
        expect(
            needs.map((one) => ({
                band: one.band,
                id: one.id,
                sub: one.sentence,
                text: one.text,
                verb: one.resolution.kind === 'place' ? undefined : servedOf(one.resolution.verb),
                where: one.machine ?? null,
                ...(one.resolution.kind === 'place' ? { loc: one.resolution.where } : {}),
                ...(one.alternative === undefined ? {} : { alt: [one.alternative.label, one.alternative.route] }),
            })),
        ).toStrictEqual(
            DEMO.needs.map((one) => {
                const raw = one as Record<string, unknown>;
                return {
                    band: raw.band,
                    id: raw.id,
                    sub: raw.sub,
                    text: raw.text,
                    verb: raw.verb,
                    where: raw.where,
                    ...(raw.loc === undefined ? {} : { loc: raw.loc }),
                    ...(raw.alt === undefined ? {} : { alt: raw.alt }),
                };
            }),
        );
    });

    test('every check of every machine, and the Health matrix and its line, are the demo\'s', () => {
        // When - the health is read and counted
        const health = value(fleet.health);
        const list = servedOf(health) ?? [];
        const demoChecks = DEMO.health as Record<string, readonly Record<string, unknown>[]>;

        // Then - checks, rows and summary agree with the demo
        for (const one of list) {
            expect(one.checks.map((c) => ({ area: c.area, at: c.at - FIXED_NOW, check: c.check, have: c.have, id: c.id, name: c.name, res: c.fix, state: c.state, want: c.want }))).toStrictEqual(demoChecks[one.machine]);
        }
        expect(
            checkRows(list).map((row) => ({ area: row.area, fail: [...row.fail], k: row.key, mf: [...row.machinefiles], name: row.name, pass: [...row.pass], unread: [...row.unread] })),
        ).toStrictEqual(DEMO.agg);
        const sum = healthOf(list);
        expect([sum.pass, sum.total, sum.fail, sum.failing, sum.unchecked, sum.line]).toStrictEqual([
            DEMO.fleet.pass,
            DEMO.fleet.n,
            DEMO.fleet.fail,
            DEMO.fleet.fm,
            DEMO.fleet.unread,
            DEMO.fleet.line,
        ]);
    });

    test('each extension resolves on each machine as the demo\'s resolve() does', () => {
        // When - every extension is resolved on every machine and device
        const extensions = value(fleet.extensions);
        const devices = value(fleet.devices);
        const all = devices.flatMap((d) => [
            { device: d.id, id: d.id, isDevice: true },
            ...(servedOf(d.machines) ?? []).map((m) => ({ device: d.id, id: m.id, isDevice: false })),
        ]);
        const demo = DEMO.resolve as Record<string, Record<string, null | { from: string; v: string; w: number }>>;

        // Then - value, origin and winner agree
        for (const extension of extensions) {
            const levels = servedOf(extension.levels);
            for (const one of all) {
                const resolved = levels === undefined ? undefined : resolveLevel(levels, one, extension.deviceOnly);
                const expected = demo[extension.id]?.[one.id] ?? null;
                expect(resolved === undefined ? null : { from: resolved.from === 'device' ? 'host' : resolved.from, v: resolved.value, w: resolved.winner }).toStrictEqual(
                    expected === null ? null : { from: expected.from, v: expected.v, w: expected.w },
                );
            }
        }
    });

    test('the programs that differ and the ones installed by hand are the demo\'s', () => {
        // Then - drift and extras per machine
        const drift = DEMO.drift as Record<string, unknown>;
        const extras = DEMO.extras as Record<string, unknown>;
        for (const id of Object.keys(drift)) {
            const file = value(fleet.machinefile(id));
            expect(servedOf(file.drift)).toStrictEqual(drift[id]);
            expect(servedOf(file.extras)).toStrictEqual(extras[id]);
        }
    });

    test('the rules, the upkeep time and the journal are the demo\'s', () => {
        // When - they are read
        const rules = servedOf(value(fleet.rules));
        const journal = servedOf(value(fleet.journal));

        // Then - each value, instants as distances from the fixed hour
        expect(rules?.upkeep).toBe(DEMO.UPKEEP_AT);
        expect(
            rules?.rules.map((r) => ({ k: r.kind, last: r.last === undefined ? null : { n: r.last.count, t: r.last.at - FIXED_NOW, ...(r.last.retried === undefined ? {} : { retried: r.last.retried }) }, on: r.on ? 1 : 0, s: r.sentence })),
        ).toStrictEqual(DEMO.rules);
        expect(
            journal?.map((j) => ({ d: j.duration, t: j.at - FIXED_NOW, what: j.what, where: j.where, who: j.who, ...(j.night ? { night: 1 } : {}), ...(j.rule === undefined ? {} : { rule: j.rule }), ...(j.result === undefined ? {} : { res: j.result }) })),
        ).toStrictEqual(DEMO.hist);
    });

    test('the Library is the demo\'s sixteen Machinefiles, each with its facts', () => {
        // When - the Library is read
        const library = value(fleet.library);

        // Then - ids, names, sentences, tags and proof
        expect(
            library.map((one) => [one.id, one.name, one.sentence, servedOf(one.tags), servedOf(one.memory), servedOf(one.proof), servedOf(one.file)]),
        ).toStrictEqual(
            DEMO.MF.map((raw) => {
                const one = raw as Record<string, unknown>;
                return [one.id, one.n, one.d, one.tags, one.mem, one.launch === 1 ? 'proven' : one.ship === 1 ? 'preview' : 'yours', one.file];
            }),
        );
    });

    test('a usage series is the demo\'s seeded one, bar for bar', () => {
        // When - two series are read
        const cpu = servedOf(value(fleet.usage('development-linux', 'cpu', '1h')));
        const memory = servedOf(value(fleet.usage('mac-mini', 'memory', '1h')));

        // Then - the demo's bars and scale
        expect(cpu).toStrictEqual({ bars: DEMO.cpu1h.a, max: DEMO.cpu1h.max });
        expect(memory).toStrictEqual({ bars: DEMO.mem.a, max: DEMO.mem.max });
    });
});

describe('the fixture\'s acts replay the demo\'s steps in memory', () => {
    test('a stop runs its two steps on the clock, then the machine is stopped and the live line says it', async () => {
        // Given - the fixture on a clock that moves by hand, its operations followed
        const time = clock();
        const fleet = fixtureFleet({ timer: time });
        const operations = latest(fleet.operations);

        // When - a stop is run, confirmed
        const ran = fleet.run({ inputs: { names: ['development-linux'] }, name: 'machines.stop' }, { kind: 'yes' });
        const running = operations.value()[0];
        time.pass(1500);
        const second = operations.value()[0];
        time.pass(900);

        // Then - the demo's steps and label, then the end said in its words
        expect(running?.label).toBe('Stopping development-linux…');
        expect(running?.steps.map(({ name, usual }) => [name, usual])).toStrictEqual([
            ['Asking it to shut down', 1500],
            ['Turning it off', 900],
        ]);
        expect([running?.step, second?.step]).toStrictEqual([0, 1]);
        await expect(ran).resolves.toStrictEqual({ kind: 'done', said: 'Stopped development-linux in 2.4 s' });
        expect(operations.value()[0]?.said).toBe('Stopped development-linux in 2.4 s');
        const machine = machinesOf(value(fleet.devices)).find(({ id }) => id === 'development-linux');
        expect(machine?.power).toBe('stopped');
    });

    test('signing in clears the need it answers, and the ghost loses a need', async () => {
        // Given - the fixture with its GitHub need
        const time = clock();
        const fleet = fixtureFleet({ timer: time });

        // When - the sign-in runs to its end
        const ran = fleet.run({ inputs: { account: 'github', on: 'development-linux' }, name: 'accounts.sign-in' }, { kind: 'yes' });
        time.pass(2500);
        await ran;

        // Then - the need is gone
        expect(value(fleet.needs).map(({ id }) => id)).not.toContain('github');
    });

    test('an act refused by the variant that refuses is said in a sentence, and changes nothing', async () => {
        // Given - the fixture that refuses every act
        const fleet = fixtureFleet({ refusing: true, timer: clock() });

        // When - a stop is run
        const ran = await fleet.run({ inputs: { names: ['development-linux'] }, name: 'machines.stop' }, { kind: 'yes' });

        // Then - a refusal in words, the machine still running
        expect(ran.kind).toBe('refused');
        expect(machinesOf(value(fleet.devices)).find(({ id }) => id === 'development-linux')?.power).toBe('running');
    });
});

describe('the engine-shaped variant', () => {
    test('every field no engine call serves is unserved, and what the engine serves stays', () => {
        // Given - the variant `unserved`
        const fleet = fixtureFleet({ timer: clock(), variant: 'unserved' });

        // When - its reads are read
        const devices = value(fleet.devices);
        const local = devices[0] as Device;
        const remote = devices[1] as Device;
        const machine = (servedOf(local.machines) ?? [])[0] as Machine;

        // Then - the facts of machines.watch and machines.show stay; the rest is unserved
        expect([local.name, local.local, machine.id, machine.power, machine.memory, machine.cpus, machine.disk]).toStrictEqual([
            'Mac mini',
            true,
            'development-linux',
            'running',
            16,
            8,
            120,
        ]);
        for (const field of [local.model, local.kept, local.version, local.cpu, machine.agent, machine.cpu, machine.colour, machine.machinefile, machine.life, remote.machines, remote.reach]) {
            expect(isUnserved(field)).toBe(true);
        }
        expect(isUnserved(value(fleet.health))).toBe(true);
        expect(isUnserved(value(fleet.rules))).toBe(true);
        expect(isUnserved(value(fleet.journal))).toBe(true);
        expect(isUnserved(value(fleet.usage('development-linux', 'cpu', '1h')))).toBe(true);
        expect(value(fleet.extensions).every((one) => isUnserved(one.levels))).toBe(true);
        expect(value(fleet.library).every((one) => isUnserved(one.tags) && isUnserved(one.proof))).toBe(true);
        const file = value(fleet.machinefile('development-linux'));
        expect(isUnserved(file.checks)).toBe(true);
    });

    test('the engine-shaped variant draws an act whose call no engine has closed', () => {
        // Then - a rebuild is not built on it, a stop is
        const fleet = fixtureFleet({ timer: clock(), variant: 'unserved' });
        expect(fleet.built('machines.rebuild')).toBe(false);
        expect(fleet.built('machines.stop')).toBe(true);
        expect(fixtureFleet({ timer: clock() }).built('machines.rebuild')).toBe(true);
    });
});
