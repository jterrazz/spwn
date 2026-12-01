import { describe, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';

import { judged } from '../__setup__/bites.ts';
import { rules } from '../__setup__/catalogue.ts';
import { filesOnDisk } from '../__setup__/files.ts';
import { measured } from '../__setup__/graph.ts';
import { load } from '../__setup__/tree.ts';

const tree = load(filesOnDisk(fileURLToPath(new URL('../../../', import.meta.url))));

describe('the repository keeps every rule', () => {
    test('no rule refuses the tree as it stands', () => {
        // Given - the repository, read from its declarations and its files

        // Then - no rule says anything of it
        expect(judged(rules, tree)).toStrictEqual({});
    });

    test('the graph reads the files of the zones and the imports between them', () => {
        // Given - the import graph of the repository
        const read = measured(tree);

        // Then - it read files, and edges among them
        expect(read.files).toBeGreaterThan(0);
        expect(read.edges).toBeGreaterThan(0);
    });
});
