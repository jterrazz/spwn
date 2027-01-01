import { describe, expect, test } from 'vitest';

import { documents } from '../../../../../composition/documents.ts';
import { readFolder } from '../folders.ts';
import { explainPlugins } from '../requests.ts';

function local(name: string, value: string) {
    return {
        webkitRelativePath: `tools/${name}`,
        size: value.length,
        arrayBuffer: async () => new TextEncoder().encode(value).buffer,
    };
}

describe('folders', () => {
    test('a broken file leaves the other definitions usable without reading scripts', async () => {
        // Given - a repository with adjacent scripts, hidden files and one invalid definition
        let read = false;
        const skipped = ['.git/config', 'plugins/search/scripts/install.sh', 'docs/guide.yaml'].map(
            (path) => ({
                ...local(path, ''),
                arrayBuffer: async () => {
                    read = true;
                    return new ArrayBuffer(0);
                },
            }),
        );
        const inputs = [
            ...skipped,
            local('machinefiles/linux.yaml', "kind: machinefile\nplugins: ['@lab/search']"),
            local('machinefiles/dev/machinefile.yaml', "kind: machinefile\nextends: '@lab/linux'"),
            local(
                'plugins/search/plugin.yaml',
                "kind: plugin\nrequires: ['@spwn/node']\napp:\n  install: { mise: search }",
            ),
            local('machinefiles/broken.yaml', 'kind: machinefile\nsize: invalid'),
        ];
        // When - the window opens a snapshot
        const folder = await readFolder(inputs, documents);
        // Then - only the matching manifests are read and their source names remain scoped
        expect(read).toBe(false);
        expect(folder.alias).toBe('lab');
        expect(folder.files.map((x) => x.name)).toStrictEqual(['dev', 'linux']);
        expect(folder.issues[0]?.path).toBe('machinefiles/broken.yaml');
        expect(folder.plugins.get('search')?.methods).toStrictEqual(['mise']);
    });

    test('both YAML suffixes work for a manifest next to its files', async () => {
        // Given - a repository using a shorter suffix and an unrelated YAML file
        const files = [
            local(
                'machinefiles/dev/machinefile.yml',
                "kind: machinefile\nplugins: ['@lab/editor']",
            ),
            local('plugins/editor/plugin.yml', 'kind: plugin'),
            local('plugins/editor/settings.yml', 'application: editor'),
        ];
        // When - the local reader inspects the folder
        const folder = await readFolder(files, documents);
        // Then - it recognizes both manifests and leaves the settings file alone
        expect(folder.files.map((file) => file.path)).toStrictEqual([
            'machinefiles/dev/machinefile.yml',
        ]);
        expect([...folder.plugins.keys()]).toStrictEqual(['editor']);
        expect(folder.issues).toStrictEqual([]);
    });

    test('a built-in or ambiguous alias leaves local definitions in a separate namespace', async () => {
        // Given - the folder is called spwn and two sources mention the same local name
        const localFiles = [
            local(
                'machinefiles/dev.yaml',
                "kind: machinefile\nplugins: ['@studio/tool', '@work/tool']",
            ),
            local('plugins/tool.yaml', 'kind: plugin'),
        ].map((file) => ({
            ...file,
            webkitRelativePath: file.webkitRelativePath.replace('tools/', 'spwn/'),
        }));
        // When - no unique project prefix can be inferred
        const folder = await readFolder(localFiles, documents);
        // Then - only the reserved built-in catalog can claim @spwn
        expect(folder.alias).toBe('local');
    });

    test('duplicate forms and oversized files do not silently win', async () => {
        // Given - two entries claiming the same name and one too large to open
        const files = [
            local('machinefiles/dev.yaml', 'kind: machinefile'),
            local('machinefiles/dev/machinefile.yaml', 'kind: machinefile'),
            { ...local('machinefiles/too-big.yaml', ''), size: 500_001 },
        ];
        // When - the window lists them
        const result = await readFolder(files, documents);
        // Then - no ambiguous document is offered for editing
        expect(result.files).toHaveLength(0);
        expect(result.issues).toHaveLength(3);
    });

    test('indirect dependencies keep their immediate origins after removing a direct entry', () => {
        // Given - two branches both request the same tool
        const deps = new Map([
            ['search', { requires: ['node'] }],
            ['browser', { requires: ['node'] }],
            ['node', { requires: ['runtime'] }],
            ['runtime', {}],
        ]);
        // When - no direct request for node remains
        const result = explainPlugins(
            { kind: 'machinefile', plugins: ['search', 'browser'] },
            (_, id) => deps.get(id),
        );
        // Then - the UI can still explain both reasons without counting node twice
        expect(result.why.get('node')).toStrictEqual(['search', 'browser']);
        expect(result.why.get('runtime')).toStrictEqual(['node']);
        expect(result.why.size).toBe(4);
    });

    test('a dependency cycle stops traversal and unknown inputs are visible', () => {
        // Given - a local catalogue that is not ready to use
        const deps = new Map([
            ['a', { requires: ['b'] }],
            ['b', { requires: ['a', 'none'] }],
        ]);
        // When - the editor expands the declared requests
        const result = explainPlugins({ kind: 'machinefile', plugins: ['a'] }, (_, name) =>
            deps.get(name),
        );
        // Then - a cycle is diagnosed without pretending an external reference is loaded
        expect(result.cycle).toStrictEqual(['a', 'b', 'a']);
        expect(result.unknown).toStrictEqual(['none']);
    });
});
