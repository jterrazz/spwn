import { rootSteps, rootWire, soundWire } from '../../__fixtures__/sound.ts';
import type { Fixture } from '../../__setup__/bites.ts';

const wire = rootWire;

const named = `the guard is named by ${rootSteps} alone`;

const carried =
    'the wire to the child of a plan carries no path of the guard: the child resolves the guard from its own program';

const budget =
    'the crate of the door holds the addon, its keychain and the one root guard in 2460 lines of Rust outside its tests';

// value: a file of Rust of the given number of lines.
export function rust(lines: number): string {
    return 'fn f() {}\n'.repeat(lines);
}

export const fixturesI35: readonly Fixture[] = [
    {
        rule: 'I-35',
        breaks: 'a file of the root child beside the steps that names the guard',
        patch: { 'packages/core/engine/system/internal/application/root/guard.ts': "export const guard = '/opt/spwn/spwn-supervise';\n" },
        says: [`packages/core/engine/system/internal/application/root/guard.ts: names spwn-supervise: ${named}`],
    },
    {
        rule: 'I-35',
        breaks: 'the program that names the guard itself',
        patch: { 'apps/engine/engine.bin.ts': "export const guard = 'spwn-supervise';\n" },
        says: [`apps/engine/engine.bin.ts: names spwn-supervise: ${named}`],
    },
    {
        rule: 'I-35',
        breaks: 'a request of the wire that carries a path of the guard',
        patch: { [wire]: soundWire.replace('readonly askpass?: string;', 'readonly askpass?: string;\n    readonly guard?: string;') },
        says: [`${wire}: Request carries guard: ${carried}`],
    },
    {
        rule: 'I-35',
        breaks: 'a step of the wire that carries a path under another name',
        patch: { [wire]: soundWire.replace('readonly does: string;', 'readonly does: string; readonly helper: string;') },
        says: [`${wire}: Step carries helper: ${carried}`],
    },
    {
        rule: 'I-35',
        breaks: 'a wire whose request is no longer read',
        patch: { [wire]: null },
        says: [`${wire}: Request is not declared: ${carried}`, `${wire}: Step is not declared: ${carried}`],
    },
];

export const fixturesI36: readonly Fixture[] = [
    {
        rule: 'I-36',
        breaks: 'a crate of the door padded past its budget',
        patch: { 'packages/native/door/src/verbs.rs': rust(1000), 'packages/native/door/src/supervise/padding.rs': rust(1461) },
        says: [`packages/native/door: 2461 lines: ${budget}`],
    },
    {
        rule: 'I-36',
        breaks: 'a build script that takes the crate past its budget',
        patch: { 'packages/native/door/src/verbs.rs': rust(2460), 'packages/native/door/build.rs': rust(1) },
        says: [`packages/native/door: 2461 lines: ${budget}`],
    },
];
