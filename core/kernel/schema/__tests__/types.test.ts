import { describe as described, wire } from '../schema.ts';
import type { Carried, Type } from '../schema.ts';
import type { recipe } from './__setup__/recipes.ts';
import { recipes } from './__setup__/recipes.ts';

type Recipe = typeof recipe extends Type<infer T> ? T : never;

// value: what a handler of a recipe is handed: the type the declaration infers, written nowhere else.
function cook(read: Recipe): string {
    const fire: 'high' | 'low' | undefined = read.heat;
    const steps = read.steps.map((step) => step.boil ?? step.fry ?? '');
    return `${read.name} ${String(read.serves)} ${fire ?? ''} ${steps.join(' ')} ${read.note?.says ?? ''}`;
}

const lamp = wire.document('lamp', { lit: wire.bool() });
const counts = wire.list(wire.number());
const bell = wire.document('bell', { loud: wire.number(), times: wire.sometimes(counts) });
const shown = wire.variants('kind', { bell, lamp });

// value: handlers written against the recipe and the bell, each wrong in one way.
const wrong = (read: Recipe, said: Carried<typeof shown>): readonly unknown[] => [
    // @ts-expect-error a key the recipe does not declare
    read.title,
    // @ts-expect-error an optional key may be absent
    read.tags.length,
    // @ts-expect-error a word the closed list does not hold
    read.heat === 'medium',
    // @ts-expect-error a text is no number
    read.name * 2,
    // @ts-expect-error an arm of a group may be absent
    read.steps[0]?.boil.length,
    // @ts-expect-error a field of one variant is not read on another
    said.lit,
];

function ring(said: Carried<typeof shown>): string {
    return said.kind === 'bell' ? String(said.loud) : String(said.lit);
}

describe('types', () => {
    test('a declaration and what reads it cannot disagree', () => {
        // Given - a recipe read whole, handed to a handler typed by its declaration alone
        const [read] = recipes.parse(
            'soup.yaml',
            'kind: recipe\nname: soup\nsteps:\n    - boil: water\nheat: low\n',
        );
        const told = read === undefined ? '' : cook(read);

        // Then - the handler reads what the declaration holds, and the lines below fail to compile
        expect(told).toBe('soup true low water ');
        expect(ring({ kind: 'bell', loud: 3 })).toBe('3');
        expect(described(shown).form).toBe('one-of');
    });

    test.each(['True', 'TRUE', 'False', 'FALSE'])(
        'a yes or no written `%s` is refused, never read as no',
        (written) => {
            // Given - a recipe whose yes or no is a word of YAML that is neither `true` nor `false`
            const [read, , refusals] = recipes.parse(
                'soup.yaml',
                `kind: recipe\nname: soup\nsteps:\n    - boil: water\nserves: ${written}\n`,
            );

            // Then - nothing is read, and the refusal names the two words that are
            expect(read).toBeUndefined();
            expect(refusals.sentences()).toStrictEqual([
                `5:9: \`serves\` is a yes or no written \`${written}\`: write \`true\` or \`false\``,
            ]);
        },
    );

    test('the compiler refuses a handler that disagrees with its declaration', () => {
        // Given - handlers written against the recipe and the bell, each wrong in one way

        // Then - each line is a compile error, and `tsc` fails as "Unused" when one compiles
        expect(wrong).toBeInstanceOf(Function);
    });
});
