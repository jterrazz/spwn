import { settled } from '@spwn/test/double';

import { sound } from '../__fixtures__/sound.ts';
import { anatomy } from '../__setup__/anatomy.ts';
import { said } from '../__setup__/bites.ts';
import { rules } from '../__setup__/catalogue.ts';
import { rust } from './__fixtures__/guard.ts';

describe('left', () => {
    afterEach(settled);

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
        const files = {
            ...sound(),
            'packages/primitives/library/helpers/x.go': 'package helpers\n',
        };

        // Then - the anatomy of the TypeScript judges it as any other name
        expect(
            said(rules, files, { breaks: '', patch: {}, rule: anatomy.id, says: [] }),
        ).toStrictEqual(['packages/primitives/library/helpers: not a name of the anatomy']);
    });
});
