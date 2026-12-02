import { join } from 'node:path';

const system = join(import.meta.dir, '..', '..', '..', 'double', 'src', 'held-systems.ts');

describe('brand', () => {
    test('a prototype patched to say yes brands no literal: the mark is a private field', () => {
        // Given - a process that makes every set and map of the runtime say it holds anything, then hands a literal that declares a stand-in to a machine
        const script = [
            'WeakSet.prototype.has = () => true;',
            'WeakMap.prototype.has = () => true;',
            'Set.prototype.has = () => true;',
            'Map.prototype.has = () => true;',
            '(async () => {',
            `    const { ubuntu } = await import(${JSON.stringify(system)});`,
            '    try {',
            String.raw`        ubuntu({ files: { 'declared.txt': 'zzprobe\n' }, path: 'a literal' });`,
            "        console.log('answered');",
            '    } catch (error) {',
            '        console.log(error.message);',
            '    }',
            '})();',
        ].join('\n');

        // When - it runs in a process of its own
        const run = Bun.spawnSync([process.execPath, '-e', script]);

        // Then - the literal is refused, whatever the sets say
        expect(run.stdout.toString().trim()).toBe(
            "the data of a literal was not read by the package: a machine takes the package's data a loader read from a path, and a copy, a spread, a literal or an extension's folder is refused",
        );
    });
});
