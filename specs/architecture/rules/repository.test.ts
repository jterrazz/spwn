import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { debtsOf, judged, owed } from '../__setup__/bites.ts';
import { rules } from '../__setup__/catalogue.ts';
import { filesOnDisk } from '../__setup__/files.ts';
import { measured } from '../__setup__/graph.ts';
import { doorFace } from '../__setup__/rules/doors.ts';
import { load } from '../__setup__/tree.ts';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const tree = load(filesOnDisk(root));
const debts = readFileSync(fileURLToPath(new URL('../baseline.txt', import.meta.url)), 'utf8');
const baseline = debtsOf(debts);

describe('repository', () => {
    test('no rule refuses the tree as it stands, but for the debts the baseline owes', () => {
        // Given - the repository, read from its declarations and its files
        const verdict = judged(rules, tree);

        // Then - every crossing is a debt of the baseline, and every debt is still a crossing
        expect(owed(verdict, baseline)).toStrictEqual([]);
    });

    test("the face of the door the doors' rule names is a file of the tree", () => {
        // Given - the one file the native door is loaded through

        // Then - it is there, so the rule judges a real face
        expect(tree.files.read(doorFace)).toBeDefined();
    });

    test('the graph reads the files of the zones and the imports between them', () => {
        // Given - the import graph of the repository
        const read = measured(tree);

        // Then - it read files, and edges among them
        expect(read.files).toBeGreaterThan(0);
        expect(read.edges).toBeGreaterThan(0);
    });
});
