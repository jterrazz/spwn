import type { Family, Rule } from '../../../contract/rule.ts';
import { read, sound, written } from '../catalogue.ts';

const families: readonly Family[] = [
    { letter: 'I', name: 'imports' },
    { letter: 'V', name: 'vocabulary' },
];

function rule(id: string, name: string): Rule<string> {
    return { check: () => [], id, name, protects: 'it' };
}

const order = 'the rules come family by family, each by its numbers';

function refusal(rules: readonly Rule<string>[]): string {
    try {
        sound(families, rules);
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

function stray(): void {
    read('a line before any crossing\n');
}

describe('catalogue', () => {
    test('testACatalogueComesFamilyByFamilyEachByItsNumbers', () => {
        // Given - a catalogue in order, and six that are not, each with the sentence that refuses it
        const refusals: readonly (readonly [readonly Rule<string>[], string])[] = [
            [[rule('V-01', 'a'), rule('I-01', 'b')], `I-01: ${order}`],
            [[rule('I-02', 'a'), rule('I-01', 'b')], `I-01: ${order}`],
            [[rule('I-01', 'a'), rule('I-01', 'b')], `I-01: ${order}`],
            [[rule('X-01', 'a')], 'X-01: no family has the letter X'],
            [[rule('I-1', 'a')], '"I-1": an id is the letter of a family, a dash and two digits'],
            [[rule('I-01', 'a'), rule('I-02', 'a')], 'I-02: its name is the name of I-01'],
        ];

        // When - each is held sound
        const refused = refusals.map(([rules]) => refusal(rules));

        // Then - the one in order is sound, and each of the others is refused in its sentence
        expect(() => {
            sound(families, [rule('I-01', 'a'), rule('I-03', 'b'), rule('V-01', 'c')]);
        }).not.toThrow();
        expect(refused).toStrictEqual(refusals.map(([, says]) => says));
    });

    test('a family has a capital letter of its own and a name, and a rule says its name and what it protects', () => {
        // Given - families that share a letter, hold no capital or no name, and rules that say nothing of themselves
        const refuse = (held: readonly Family[], rules: readonly Rule<string>[]): string => {
            try {
                sound(held, rules);
                return '';
            } catch (error) {
                return error instanceof Error ? error.message : String(error);
            }
        };
        const says = 'I-01: a rule says its name, what it protects, and has its check';

        // When - each is held sound
        const refused = [
            refuse(
                [
                    { letter: 'I', name: 'imports' },
                    { letter: 'I', name: 'again' },
                ],
                [],
            ),
            refuse([{ letter: 'I', name: '' }], []),
            refuse([{ letter: 'i', name: 'imports' }], []),
            refuse(families, [{ check: () => [], id: 'I-01', name: '', protects: 'it' }]),
            refuse(families, [{ check: () => [], id: 'I-01', name: 'a', protects: '' }]),
        ];

        // Then - each is refused in its sentence
        expect(refused).toStrictEqual([
            'the letter I names two families',
            'the family "I" is no capital letter with a name',
            'the family "i" is no capital letter with a name',
            says,
            says,
        ]);
    });

    test('testReportsReadAsTheyWereWritten', () => {
        // Given - two reports, one with two sentences and one with none
        const reports = [
            { breaks: 'two sentences', says: ['a: one', 'b: two'] },
            { breaks: 'nothing said', says: [] },
        ];

        // When - they are written, and read back, and a stray line is read
        const text = written(reports);

        // Then - the text is exact, the reading answers the same reports, and a stray line is refused
        expect(text).toBe('-- two sentences --\na: one\nb: two\n-- nothing said --\n');
        expect(read(text)).toStrictEqual(reports);
        expect(stray).toThrow(new Error('line 1: a report opens with `-- <breaks> --`'));
    });
});
