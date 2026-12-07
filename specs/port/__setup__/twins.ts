import { brickOf } from '../../__setup__/oracle.ts';
import type { Facts } from './layer.ts';

// value: the title a Go test is given as a TypeScript test: its name with `test` for `Test`.
function twin(name: string): string {
    return `test${name.slice('Test'.length)}`;
}

// invariant: a Go test has a twin when a test of its brick, in any folder of it, ran, passed and asserted, named
// `test<Name>` alone or followed by a colon and what it does, on the system the Go test runs on: a Go test of macOS
// alone in the macOS VM's report, every other in this machine's; a twin that asserted nothing is named as that, never
// counted, two twins of one name in a brick are refused, and so are two Go tests of one name in a brick. A brick is the nearest folder holding a `brick.yaml`: a twin
// of another brick never counts.
export function twinless(found: Facts): readonly string[] {
    const owes = new Set(found.owed.map((one) => `${one.path}::${one.name}`));
    return found.goTests.flatMap((one) => {
        const key = `${one.path}::${one.name}`;
        const brick = brickOf(found.zone, found.bricks, one.path);
        const title = twin(one.name);
        const onMac = found.systems.get(one.path) === 'darwin';
        const report = onMac ? found.passedOnMac : found.passed;
        if (owes.has(key) || found.dropped.has(key)) {
            return [];
        }
        const namesake = found.goTests.filter(
            (other) =>
                other.name === one.name &&
                other.path !== one.path &&
                brickOf(found.zone, found.bricks, other.path) === brick,
        );
        if (namesake.length > 0) {
            return [
                `${key} has the name of another Go test of ${brick}, ${namesake.map((other) => other.path).join(', ')}: one twin cannot satisfy both`,
            ];
        }
        if (report === undefined) {
            return [
                `${key} runs on macOS alone, and no report of the macOS VM was given (make port-layer MACOS=<report>)`,
            ];
        }
        const twins = report.filter(
            (ran) =>
                brickOf(found.zone, found.bricks, ran.file) === brick &&
                (ran.name === title || ran.name.startsWith(`${title}:`)),
        );
        const repeated = twins.find(
            (ran, at) => twins.findIndex((other) => other.name === ran.name) !== at,
        );
        if (repeated !== undefined) {
            const count = twins.filter((ran) => ran.name === repeated.name).length;
            return [
                `${key} has ${String(count)} twins \`${repeated.name}\` in ${brick}: a Go name has one twin`,
            ];
        }
        if (twins.some((passing) => passing.assertions > 0)) {
            return [];
        }
        return [
            twins.length === 0
                ? `${key} has no twin \`${title}\` that ran and passed in ${brick}${onMac ? ' on macOS' : ''}, and no line of untranslated.txt`
                : `${key} has a twin \`${title}\` that asserts nothing`,
        ];
    });
}
