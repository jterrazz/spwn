import type { Form } from '../schema.ts';
import { recipes } from './__setup__/recipes.ts';

// value: each scalar the oracle read, with the form go-yaml v3 gave it (`0` nothing, `1` text, `2` a number, `3` a yes
// or no), as `specs/port/schema-fuzz/driver` printed them on bench 2 on 2026-12-02.
const forms: readonly (readonly [string, Form])[] = [
    ['1e999', 1],
    ['.5e400', 1],
    ['0777', 2],
    ['08', 2],
    ['9223372036854775808', 2],
    ['18446744073709551616', 2],
    ['-9223372036854775809', 2],
    ['True', 3],
    ['TRUE', 3],
    ['on', 1],
    ['+.inf', 2],
    ['2001-12-14', 1],
    ["'1:20'", 1],
    ['0x', 1],
    ['-0b101', 2],
    ['0b2', 1],
    ['1_0.5', 2],
    ['.1_0', 2],
    ['1e3_0', 2],
    ["''", 1],
    ['~', 0],
    ['NULL', 0],
    ['Null', 0],
    ['nULL', 1],
    ['-.Inf', 2],
    ['0o8', 1],
    ['1.', 2],
    ['+', 1],
    ['12e', 1],
    ['0X1f', 2],
    ['0B1', 2],
    ['0O7', 2],
    ['00', 2],
    ['-00', 2],
    ['+0x1F', 2],
    ['1e3', 2],
    ['.5', 2],
    ['-0', 2],
    ['.inf', 2],
    ['.NaN', 2],
    ['0o17', 2],
    ['1_000', 2],
    ['+1', 2],
    ['0b11', 2],
    ['0x1F', 2],
    ['yes', 1],
    ['null', 0],
    ['! 12', 2],
    ['!!str 1', 1],
    ['!!binary x', 1],
    ['!!null x', 0],
    ['! x', 1],
    ['!<tag:yaml.org,2002:int> y', 2],
];

describe('resolve', () => {
    test.each(forms)(
        'a scalar written %s is read in the form the oracle gave it',
        (written, form) => {
            // Given - one scalar, in a list of a recipe
            const [root] = recipes.judge('scalar.yaml', `kind: recipe\ntags: [${written}]\n`);

            // Then - its form is the oracle's
            expect(root?.at('tags')[0]?.items[0]?.form).toBe(form);
        },
    );
});
