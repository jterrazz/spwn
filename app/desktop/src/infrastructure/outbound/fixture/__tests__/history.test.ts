import { describe, expect, test } from 'vitest';

import { servedOf } from '../../../../application/fleet/read.ts';
import { fixtureFleet } from '../fleet.ts';
import { FIXED_NOW } from '../state.ts';
import { clock, tight, value } from './bench.ts';
import DEMO from './demo.json' with { type: 'json' };

describe('history', () => {
    test("the rules, the upkeep time and the journal are the demo's", () => {
        // Given - the fixture on the demo's hour
        const fleet = fixtureFleet({ timer: clock() });

        // When - they are read
        const rules = servedOf(value(fleet.rules));
        const journal = servedOf(value(fleet.journal));

        // Then - each value, instants as distances from the fixed hour
        expect(rules?.upkeep).toBe(DEMO.UPKEEP_AT);
        expect(
            rules?.rules.map((r) => ({
                k: r.kind,
                last:
                    r.last === undefined
                        ? null
                        : {
                              n: r.last.count,
                              t: r.last.at - FIXED_NOW,
                              ...(r.last.retried === undefined ? {} : { retried: r.last.retried }),
                          },
                on: r.on ? 1 : 0,
                s: r.sentence,
            })),
        ).toStrictEqual(tight(DEMO.rules));
        expect(
            journal?.map((j) => ({
                d: j.duration,
                t: j.at - FIXED_NOW,
                what: j.what,
                where: j.where,
                who: j.who,
                ...(j.night === true ? { night: 1 } : {}),
                ...(j.rule === undefined ? {} : { rule: j.rule }),
                ...(j.result === undefined ? {} : { res: j.result }),
            })),
        ).toStrictEqual(DEMO.hist);
    });
});
