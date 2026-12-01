import core from '../../../core/studio.config.ts';
import extensions from '../../../extensions/studio.config.ts';
import primitives from '../../../primitives/studio.config.ts';
import { fieldOf } from '../__setup__/fields.ts';
import { brickLayers } from '../__setup__/layers.ts';

type Layer = ReturnType<typeof brickLayers>[number];

// value: the names of the layers that refuse an import, matched as dependency-cruiser matches them: the `from` path,
// then the `to` path and its `pathNot`, each `$n` standing for what the `from` path caught.
function refused(layers: readonly Layer[], from: string, to: string): readonly string[] {
    return layers
        .filter((layer) => {
            const caught = new RegExp(layer.from.path, 'u').exec(from);
            const spares = layer.from.pathNot;
            if (caught === null || (spares !== undefined && new RegExp(spares, 'u').test(from))) {
                return false;
            }
            const bound = (pattern: string): RegExp =>
                new RegExp(pattern.replaceAll(/\$(?<group>\d)/gu, (_, group: string) => caught[Number(group)] ?? ''), 'u');
            const { pathNot } = layer.to;
            return bound(layer.to.path).test(to) && (pathNot === undefined || !bound(pathNot).test(to));
        })
        .map((layer) => layer.name);
}

const flat = brickLayers('[^/]+');

// value: each crossing of the oracle's I-05 and I-08 fixtures, from a member's root, and the layer that refuses it; a
// test is held as the oracle holds it: below a layer it imports that layer's neighbours alone, and an adapter's test
// imports no other adapter.
const crossings = [
    ['board/contract/post.ts', 'board/internal/domain/board.ts', 'a-contract-imports-no-layer-after-it'],
    ['board/internal/domain/board.ts', 'board/internal/application/gateway/gateway.ts', 'a-domain-imports-no-layer-after-it'],
    ['accounts/internal/application/signins.ts', 'accounts/internal/infrastructure/local/local.ts', 'an-application-imports-no-adapter'],
    ['board/internal/infrastructure/files/files.ts', 'board/composition.ts', 'an-adapter-imports-no-composition'],
    ['board/internal/application/board.ts', 'board/internal/infrastructure/files/files.ts', 'an-application-imports-no-adapter'],
    ['board/internal/infrastructure/files/files.ts', 'board/internal/infrastructure/memory/memory.ts', 'an-adapter-imports-no-other'],
    ['board/internal/infrastructure/files/__tests__/files.test.ts', 'board/internal/infrastructure/memory/memory.ts', 'an-adapter-imports-no-other'],
    ['board/internal/domain/__tests__/board.test.ts', 'board/internal/application/board.ts', 'a-domain-imports-no-layer-after-it'],
] as const;

// value: what the oracle keeps: a layer importing the ones before it, the composition its adapters, a proof of the
// brick's `specs/` anything, a test its own module or the proofs, and a brick its neighbour's contract.
const kept = [
    ['board/internal/domain/board.ts', 'board/contract/post.ts'],
    ['board/composition.ts', 'board/internal/infrastructure/files/files.ts'],
    ['board/specs/fake/fake.ts', 'board/internal/infrastructure/files/files.ts'],
    ['board/internal/infrastructure/files/__tests__/files.test.ts', 'board/internal/infrastructure/files/files.ts'],
    ['board/internal/domain/__tests__/board.test.ts', 'board/specs/fake/fake.ts'],
    ['board/internal/application/board.ts', 'journal/contract/journal.ts'],
] as const;

function declared(config: unknown): unknown {
    return fieldOf(fieldOf(fieldOf(config, 'typescript'), 'architecture'), 'layers');
}

describe('layers', () => {
    test("each crossing of the oracle's I-05 and I-08 fixtures is refused by its layer", () => {
        // Given - the layers of a brick one folder below its member's root

        // Then - each crossing is refused, by the one layer that owns it
        expect(crossings.map(([from, to]) => refused(flat, from, to))).toStrictEqual(crossings.map(([, , name]) => [name]));
    });

    test('what the oracle keeps is refused by no layer', () => {
        // Given - the imports the oracle's sound tree makes

        // Then - no layer refuses them
        expect(kept.map(([from, to]) => refused(flat, from, to))).toStrictEqual(kept.map(() => []));
    });

    test("the core's bricks are two folders below its root", () => {
        // Given - the layers of a brick of a zone of the core
        const nested = brickLayers('[^/]+/[^/]+');

        // Then - its contract is held, and a neighbour's contract is reached
        expect(refused(nested, 'machine/setting/contract/set.ts', 'machine/setting/internal/domain/set.ts')).toStrictEqual([
            'a-contract-imports-no-layer-after-it',
        ]);
        expect(refused(nested, 'machine/setting/internal/application/set.ts', 'machine/machine/contract/list.ts')).toStrictEqual([]);
    });

    test('each zone on Bun hands the toolchain the layers of its bricks', () => {
        // Given - the layer maps the three zones declare

        // Then - each is the layers of a brick at its depth
        expect([declared(core), declared(extensions), declared(primitives)]).toStrictEqual([
            brickLayers('[^/]+/[^/]+'),
            flat,
            flat,
        ]);
    });
});
