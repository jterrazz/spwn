import { describe as described, wire } from '../schema.ts';
import type { Carried, Type } from '../schema.ts';
import type { recipe } from './support/recipes.ts';
import { recipes } from './support/recipes.ts';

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

function ring(said: Carried<typeof shown>): string {
    return said.kind === 'bell' ? String(said.loud) : String(said.lit);
}

describe('typed', () => {
    test('a declaration and what reads it cannot disagree', () => {
        // Given - a recipe read whole, handed to a handler typed by its declaration alone
        const [read] = recipes.parse(
            'soup.yaml',
            'kind: recipe\nname: soup\nsteps:\n    - boil: water\nheat: low\n',
        );
        const told = read === undefined ? '' : cook(read);

        // Then - the recipe has its default, the bell rings three times and its declaration is a variant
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

    // value: only the type checker can reject an unsafe handler before it runs. The parser is exercised above.
    test('the inferred recipe type restricts a handler to the declared fields and values', () => {
        // Given - the handler takes the recipe inferred from its declaration
        type Step = Recipe['steps'][number];

        // Then - names are text, tags and step arms can be absent, and heat has two possible settings
        expectTypeOf<Recipe>().not.toHaveProperty('title');
        expectTypeOf<Recipe['name']>().toBeString();
        expectTypeOf<Recipe['tags']>().toEqualTypeOf<readonly string[] | undefined>();
        expectTypeOf<Step['boil']>().toEqualTypeOf<string | undefined>();
        expectTypeOf<Recipe['heat']>().toEqualTypeOf<'high' | 'low' | undefined>();
    });

    test('a handler must distinguish a lamp from a bell before reading its fields', () => {
        // Given - a handler shared by both variants
        type Signal = Carried<typeof shown>;

        // Then - only the lamp carries a light switch
        expectTypeOf<Signal>().not.toHaveProperty('lit');
        expectTypeOf<Extract<Signal, { kind: 'lamp' }>['lit']>().toBeBoolean();
    });
});
