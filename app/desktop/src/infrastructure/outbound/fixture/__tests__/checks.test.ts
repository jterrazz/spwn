import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

import { servedOf } from '../../../../application/fleet/read.ts';
import { checkRows, healthOf } from '../../../../application/fleet/rules.ts';
import { fixtureFleet } from '../fleet.ts';
import { FIXED_NOW } from '../state.ts';
import { clock, fieldsOf, tight, value } from './bench.ts';
import DEMO from './demo.json' with { type: 'json' };

describe('checks', () => {
    test("every check of every machine is the demo's, read at its instant", () => {
        // Given - the fixture on the demo's hour
        const fleet = fixtureFleet({ timer: clock() });

        // When - the health is read
        const list = servedOf(value(fleet.health)) ?? [];
        const checks = list.map((one) => [
            one.machine,
            one.checks.map((c) => ({
                area: c.area,
                at: c.at - FIXED_NOW,
                check: c.check,
                have: c.have,
                id: c.id,
                name: c.name,
                res: c.fix,
                state: c.state,
                want: c.want,
            })),
        ]);

        // Then - each machine's checks are the demo's checks()
        expect(Object.fromEntries(checks)).toStrictEqual(tight(DEMO.health));
    });

    test('every command of the program the demo shows is one the program has', () => {
        // Given - the commands of the program, and each one the demo shows after its name
        const commands = readFileSync(
            new URL('../../../../../../../docs/reference/commands.md', import.meta.url),
            'utf8',
        );
        const has = new Set(
            [...commands.matchAll(/`spwn (?<name>[a-z][a-z -]*)`/gu)].map(
                (one) => one.groups?.name,
            ),
        );
        const shown = [
            ...JSON.stringify(DEMO).matchAll(/"spwn-next (?<words>[a-z]+(?: [a-z][a-z-]*)?)/gu),
        ].map((one) => one.groups?.words);

        // Then - it shows some, and none that is not there
        expect(shown).toContain('accounts list');
        expect(shown.filter((words) => !has.has(words))).toStrictEqual([]);
    });

    test("the Health matrix and its line are the demo's", () => {
        // Given - the fixture's health
        const fleet = fixtureFleet({ timer: clock() });
        const list = servedOf(value(fleet.health)) ?? [];

        // When - it is counted
        const rows = checkRows(list).map((row) => ({
            area: row.area,
            fail: [...row.fail],
            k: row.key,
            mf: [...row.machinefiles],
            name: row.name,
            pass: [...row.pass],
            unread: [...row.unread],
        }));
        const sum = healthOf(list);
        const failing = new Set(rows.flatMap((row) => row.fail)).size;

        // Then - the rows and the summary agree with the demo
        expect(rows).toStrictEqual(tight(DEMO.agg));
        expect([sum.pass, sum.total, sum.fail, failing, sum.unchecked, sum.line]).toStrictEqual([
            DEMO.fleet.pass,
            DEMO.fleet.n,
            DEMO.fleet.fail,
            DEMO.fleet.fm,
            DEMO.fleet.unread,
            DEMO.fleet.line,
        ]);
    });

    test("the programs that differ and the ones installed by hand are the demo's", () => {
        // Given - the fixture, and the machines the demo lists programs for
        const fleet = fixtureFleet({ timer: clock() });
        const ids = Object.keys(DEMO.drift);

        // When - each machine's Machinefile is read
        const files = ids.map((id) => value(fleet.machinefile(id)));

        // Then - its drift and its extras are the demo's
        expect(files.map((file) => servedOf(file.drift))).toStrictEqual(
            ids.map((id) => tight(fieldsOf(DEMO.drift)[id])),
        );
        expect(files.map((file) => servedOf(file.extras))).toStrictEqual(
            ids.map((id) => tight(fieldsOf(DEMO.extras)[id])),
        );
    });
});
