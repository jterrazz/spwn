import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import core from '../../../core/studio.config.ts';
import extensions from '../../../extensions/studio.config.ts';
import primitives from '../../../primitives/studio.config.ts';
import { filesOnDisk } from '../../__setup__/files.ts';
import { debtsOf, judged, owed } from '../__setup__/bites.ts';
import { rules } from '../__setup__/catalogue.ts';
import { fieldOf } from '../__setup__/fields.ts';
import { measured } from '../__setup__/graph.ts';
import { brickLayers } from '../__setup__/layers.ts';
import { isScript, walk } from '../__setup__/place.ts';
import { doorFace } from '../__setup__/rules/doors.ts';
import { adapter, kernelFace, reach, simulated } from '../__setup__/rules/schedule.ts';
import { load } from '../__setup__/tree.ts';

function declared(config: unknown): unknown {
    return fieldOf(fieldOf(fieldOf(config, 'typescript'), 'architecture'), 'layers');
}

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

        // Then - it is there and loads the addon, so the rule judges the real face
        expect(tree.files.read(doorFace)?.includes('process.dlopen(')).toBe(true);
    });

    test('what a simulated test composes, and the real kernel, are files of the tree', () => {
        // Given - the roots the rule of a simulated world reads from, and the kernel it leaves to the real adapter
        const named = [...simulated, kernelFace];

        // Then - each is there, so the rule judges the real compositions
        expect(named.filter((file) => tree.files.read(file) === undefined)).toStrictEqual([]);
    });

    test('the system createSystem builds reaches no file of the real kernel, at any depth, so no door is loaded over another kernel', () => {
        // Given - the files the policy `createSystem` hands the kernel to reaches by value, and the real kernel's own
        const folder = kernelFace.slice(0, kernelFace.lastIndexOf('/'));
        const policy = reach(tree, [`${folder}/local.ts`]);
        const own = adapter(tree);

        // Then - the policy is there, and none of the real kernel's files is among what it reaches
        expect([policy.size > 1, [...policy].filter((file) => own.has(file))]).toStrictEqual([
            true,
            [],
        ]);
    });

    test('each zone on Bun that holds TypeScript hands the toolchain the layers of its bricks, and one that holds none hands no map', () => {
        // Given - the layer maps the three zones declare, and whether the primitives hold a file of TypeScript, which since the Machine cut they do not until a lot of T3-PRIM ports one
        const maps = [declared(core), declared(extensions), declared(primitives)];
        const typed = walk(tree, 'primitives', isScript).some(
            (file) => !file.endsWith('studio.config.ts'),
        );

        // Then - each is the layers of a brick at its depth, and the primitives' map stands exactly while they hold TypeScript, the toolchain refusing a map with nothing to cruise
        expect(maps).toStrictEqual([
            brickLayers('[^/]+/[^/]+'),
            brickLayers('[^/]+'),
            typed ? brickLayers('[^/]+') : undefined,
        ]);
    });

    test('the graph reads the files of the zones and the imports between them', () => {
        // Given - the import graph of the repository
        const read = measured(tree);

        // Then - it read files, and edges among them
        expect(read.files).toBeGreaterThan(0);
        expect(read.edges).toBeGreaterThan(0);
    });
});
