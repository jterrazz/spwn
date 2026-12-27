import type { Fixture } from '../../__setup__/bites.ts';

const why =
    'a built-in is the same for every proof and every module of the process, and a proof that patches one makes every check that stands on it say what the proof wants';

export const fixturesI29: readonly Fixture[] = [
    {
        rule: 'I-29',
        breaks: 'a proof that makes every weak set say it holds anything',
        patch: {
            'packages/test/specs/emulator/patch.test.ts': 'WeakSet.prototype.has = () => true;\n',
        },
        says: [`packages/test/specs/emulator/patch.test.ts: line 1 changes a built-in: ${why}`],
    },
    {
        rule: 'I-29',
        breaks: 'a file that changes the prototype of Object by a property of a global',
        patch: { 'specs/port/object.test.ts': "Object.prototype['polluted'] = true;\n" },
        says: [`specs/port/object.test.ts: line 1 changes a built-in: ${why}`],
    },
    {
        rule: 'I-29',
        breaks: 'a file that sets a property of globalThis',
        patch: { 'apps/engine/engine.ts': 'globalThis.fetch = () => undefined;\n' },
        says: [`apps/engine/engine.ts: line 1 changes a built-in: ${why}`],
    },
    {
        rule: 'I-29',
        breaks: 'a file that defines a property of a prototype through Object.defineProperty',
        patch: {
            'specs/port/define.test.ts':
                "Object.defineProperty(Map.prototype, 'has', { value: () => true });\n",
        },
        says: [`specs/port/define.test.ts: line 1 changes a built-in: ${why}`],
    },
    {
        rule: 'I-29',
        breaks: 'a file that deletes a member of a built-in',
        patch: { 'specs/port/delete.test.ts': 'delete Array.prototype.map;\n' },
        says: [`specs/port/delete.test.ts: line 1 changes a built-in: ${why}`],
    },
];
