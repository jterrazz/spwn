import { filesOf } from '../../__setup__/files.ts';
import { member, sound } from '../__fixtures__/sound.ts';
import { factsOf } from '../__setup__/graph.ts';
import { memberOf } from '../__setup__/members.ts';
import { load } from '../__setup__/tree.ts';

function tree(more: Readonly<Record<string, string>>): ReturnType<typeof load> {
    return load(filesOf({ ...sound(), ...more }));
}

const every = [
    "import { a } from './a.ts';",
    "import type { B } from './b.ts';",
    "export * from './c.ts';",
    "export { d } from './d.ts';",
    "export const e = await import('./e.ts');",
    "export const f = require('./f.ts');",
    "export type G = typeof import('./g.ts');",
    "import h = require('./h.ts');",
].join('\n');

describe('graph', () => {
    test('every form of an import is an edge, the type-only ones included', () => {
        // Given - a file that imports in each form TypeScript has
        const read = factsOf(
            tree({ 'packages/core/kernel/call/every.ts': every }),
            'packages/core/kernel/call/every.ts',
        );

        // Then - each is an edge of its kind, resolved to its file
        expect(read.edges.map((edge) => [edge.kind, edge.target])).toStrictEqual([
            ['import', { kind: 'local', path: 'packages/core/kernel/call/a.ts' }],
            ['type', { kind: 'local', path: 'packages/core/kernel/call/b.ts' }],
            ['export', { kind: 'local', path: 'packages/core/kernel/call/c.ts' }],
            ['export', { kind: 'local', path: 'packages/core/kernel/call/d.ts' }],
            ['dynamic', { kind: 'local', path: 'packages/core/kernel/call/e.ts' }],
            ['require', { kind: 'local', path: 'packages/core/kernel/call/f.ts' }],
            ['type', { kind: 'local', path: 'packages/core/kernel/call/g.ts' }],
            ['require', { kind: 'local', path: 'packages/core/kernel/call/h.ts' }],
        ]);
        expect(read.unread).toStrictEqual([]);
    });

    test('an import whose module is a value is read as unread, never skipped', () => {
        // Given - a dynamic import and a require of a name held in a value
        const said =
            "const name = 'x';\nexport const a = await import(name);\nexport const b = require(name + '.ts');\n";
        const read = factsOf(
            tree({ 'packages/core/kernel/call/value.ts': said }),
            'packages/core/kernel/call/value.ts',
        );

        // Then - both are named as unread, and no edge is made of them
        expect(read.unread).toStrictEqual(['import(name)', "require(name + '.ts')"]);
        expect(read.edges).toStrictEqual([]);
    });

    test('a package of the workspace resolves through its exports, a pattern and a condition included', () => {
        // Given - a zone that exports by a pattern and by a condition
        const exported = member('@spwn/core', {
            exports: {
                './kernel/*': './kernel/*/call.ts',
                './plugin': { bun: './plugin/plugin.ts', default: './plugin/none.ts' },
            },
        });
        const said =
            "import '@spwn/core/kernel/call';\nimport '@spwn/core/plugin';\nimport '@spwn/core/engine';\nimport 'node:fs';\nimport 'yaml';\n";
        const read = factsOf(
            tree({
                'packages/core/package.json': exported,
                'packages/primitives/library/x.ts': said,
            }),
            'packages/primitives/library/x.ts',
        );

        // Then - each lands on its file, or says why it lands nowhere
        expect(read.edges.map((edge) => edge.target)).toStrictEqual([
            { kind: 'local', path: 'packages/core/kernel/call/call.ts' },
            { kind: 'local', path: 'packages/core/plugin/plugin.ts' },
            { kind: 'unexported', member: '@spwn/core' },
            { kind: 'builtin', name: 'node:fs' },
            { kind: 'library', name: 'yaml' },
        ]);
    });

    test('a relative import is probed as the bundler probes it', () => {
        // Given - an import with no extension, one of a folder, and one by the name of its built file
        const said = "import './call';\nimport '../command';\nimport './call.js';\n";
        const read = factsOf(
            tree({
                'packages/core/kernel/command/index.ts': 'export {};\n',
                'packages/core/kernel/call/probe.ts': said,
            }),
            'packages/core/kernel/call/probe.ts',
        );

        // Then - the file, the folder's index and the source of the built file are found
        expect(read.edges.map((edge) => edge.target)).toStrictEqual([
            { kind: 'local', path: 'packages/core/kernel/call/call.ts' },
            { kind: 'local', path: 'packages/core/kernel/command/index.ts' },
            { kind: 'local', path: 'packages/core/kernel/call/call.ts' },
        ]);
    });

    test("a member's files end where a nested member begins", () => {
        // Given - the zone of the primitives and a primitive's package nested in it
        const read = tree({});

        // Then - each file belongs to the deepest member that holds it
        expect(memberOf(read, 'packages/primitives/trace/package/src/index.ts')?.name).toBe(
            '@spwn/trace',
        );
        expect(memberOf(read, 'packages/primitives/library/composition.ts')?.name).toBe(
            '@spwn/primitives',
        );
        expect(memberOf(read, 'packages/core/extension/extension.ts')?.name).toBe('@spwn/core');
        expect(memberOf(read, 'store/machines/plugins/timezone.yaml')).toBeUndefined();
    });
});
