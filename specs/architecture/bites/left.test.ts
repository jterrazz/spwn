import { settled } from '@spwn/test/double';

import { osZone, product, sound, zone } from '../__fixtures__/sound.ts';
import { anatomy } from '../__setup__/anatomy.ts';
import { judged, said } from '../__setup__/bites.ts';
import { rules } from '../__setup__/catalogue.ts';
import { rust } from './__fixtures__/guard.ts';

describe('left', () => {
    afterEach(settled);

    test('a space whose zone left is held when a part of it is drafted with its home in the drafts of the core', () => {
        // Given - the sound tree whose OS space is no zone, and whose product says its part Workflows is drafted under __drafts__/outline/core/os
        const files = {
            ...sound(),
            'packages/core/os/zone.yaml': zone(
                'packages/core/os',
                osZone.replace('space: os\n', ''),
            ),
            '__drafts__/outline/core/os/zone.yaml': zone('packages/core/os', osZone),
            'product.yaml': `${product}parts:\n    - {name: Workflows, space: os, state: drafted, home: [__drafts__/outline/core/os]}\n`,
        };

        // Then - the rule of the spaces says nothing of it
        expect(said(rules, files, { breaks: '', patch: {}, rule: 'I-13', says: [] })).toStrictEqual(
            [],
        );
    });

    test('a file of Go under __drafts__ is a draft, which no rule judges, and a draft that imports itself is read by none', () => {
        // Given - the sound tree with a brick saved among the drafts, an outline's code importing its own file, and a Makefile whose comment names the drafts
        const files = {
            ...sound(),
            '__drafts__/go/core/agent/agent/agent.go': 'package agent\n',
            '__drafts__/outline/primitives/spec/package/src/index.ts':
                "export { check } from './internal/check.ts';\n",
            '__drafts__/outline/primitives/spec/package/src/internal/check.ts':
                'export const check = 0;\n',
            Makefile:
                '# value: the drafts, __drafts__/, are read by no target.\ncheck:\n\tbun test ./packages/core\n',
        };

        // Then - no rule says anything of them
        expect(judged(rules, files)).toStrictEqual({});
    });

    test('a crate of the door at its budget is refused by no rule, its tests, its proofs and its build left out', () => {
        // Given - the sound tree with 2460 lines of the door's Rust, and as many again in its tests, its proofs and its build
        const files = {
            ...sound(),
            'packages/native/door/src/verbs.rs': rust(2459),
            'packages/native/door/build.rs': rust(1),
            'packages/native/door/src/verbs_test.rs': rust(2460),
            'packages/native/door/tests/supervise.rs': rust(2460),
            'packages/native/door/target/debug/build/out.rs': rust(2460),
        };

        // Then - the rule of the door's budget says nothing of it
        expect(said(rules, files, { breaks: '', patch: {}, rule: 'I-36', says: [] })).toStrictEqual(
            [],
        );
    });

    test('a file in a folder the anatomy does not name is refused, whatever its language', () => {
        // Given - the sound tree with a Go file where the anatomy knows no folder
        const files = { ...sound(), 'packages/primitives/board/helpers/x.go': 'package helpers\n' };

        // Then - the anatomy of the TypeScript judges it as any other name
        expect(
            said(rules, files, { breaks: '', patch: {}, rule: anatomy.id, says: [] }),
        ).toStrictEqual(['packages/primitives/board/helpers: not a name of the anatomy']);
    });
});
