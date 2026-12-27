import { packageData } from '@spwn/test/data';
import { grounds, systems } from '@spwn/test/double';

import { document } from '../../../../manifest.ts';
import type { Manifest } from '../../../../manifest.ts';
import type { Effect } from '../../../../plugin.ts';
import { check } from './check.ts';
import { programs } from './findings.ts';
import type { Reads } from './findings.ts';
import { play } from './play.ts';
import { taken } from './taken.ts';
import { vouched } from './vouched.ts';
import { withholds } from './withholds.ts';

export { check } from './check.ts';
export { vouched } from './vouched.ts';
export { withholds } from './withholds.ts';

// invariant: the proof of one setting that says it has an effect: the steps of the effect claim root only where the
// manifest says it needs sudo, no secret is taken nor repeated, and the effect is set to each value the setting takes
// and taken back on the fake systems; one that takes any text is held sound here, and proved by `proves`.
function proved(manifest: Manifest, given: Effect, values: readonly string[]): string[] {
    const findings = vouched(manifest, given, ...values);
    const withheld = withholds(given, ...values);
    if (withheld !== undefined) {
        findings.push(withheld.message);
    }
    if (values.length > 0) {
        return [...findings, ...check(given, ...values)];
    }
    const unsound = given.sound();
    return unsound === undefined ? findings : [...findings, `${given.name}: ${unsound.message}`];
}

// invariant: the one run of a manifest on the fake systems, which the gate hands each case that claims an effect:
// every setting the document says has an effect is set to each value it takes and taken back, by the effect of that
// name, and leaves each system as it was. A setting that takes any text lists no value: its effect is held sound here,
// and proved on the values its own proof names, by `proves`. A document that sets nothing on a system is red:
// undefined says an effect was seen.
export function run(effects: readonly Effect[]): (text: string) => Error | undefined {
    return (text) => {
        const [manifest, , refused] = document.parse('manifest', text);
        if (manifest === undefined || refused.length > 0) {
            return new Error(refused.error());
        }
        const findings: string[] = [];
        let seen = 0;
        for (const setting of (manifest.settings ?? []).filter((one) => one.effect)) {
            const given = effects.find((one) => one.name === setting.name);
            if (given === undefined) {
                findings.push(
                    `the setting ${setting.name} has an effect, and no effect has its name`,
                );
                continue;
            }
            seen += 1;
            findings.push(...proved(manifest, given, setting.values ?? []));
        }
        if (seen === 0 && findings.length === 0) {
            return new Error(
                'no setting of the document has an effect: nothing is set on a system',
            );
        }
        return findings.length > 0 ? new Error(findings.join('; ')) : undefined;
    };
}

// invariant: the proof of an effect whose setting takes any text, on the values its own proof names: the same proof
// `run` gives a setting that lists its values, every finding said.
export function proves(given: Effect, ...values: readonly string[]): Error | undefined {
    const findings = check(given, ...values);
    return findings.length > 0 ? new Error(findings.join('; ')) : undefined;
}

// value: what each program reads of a machine of each system that has the programs of the steps, booted on a ground a
// case lays, as `git/included`, and brought to a value by the effect, by the name of the system; a value refused, a
// ground no case lays and a step that does not exit 0 are an error.
export function reads(
    given: Effect,
    value: string,
    ground: string,
): Readonly<Record<string, Reads>> {
    const laid = grounds(packageData())[ground];
    if (laid === undefined) {
        throw new Error(`no case lays the ground ${ground}`);
    }
    const steps = given.set === undefined ? new Error('it sets nothing') : taken(given.set, value);
    if (steps instanceof Error) {
        throw steps;
    }
    const read: Record<string, Reads> = {};
    for (const system of systems(packageData()).filter((one) => one.has(programs(steps)))) {
        const machine = system.boot(laid);
        const place = { phase: 'set', value, where: `${given.name} on ${system.name}` };
        const failed = play(machine, place, steps);
        if (failed.length > 0) {
            throw new Error(failed.join('; '));
        }
        read[system.name] = machine.observe();
    }
    return read;
}
