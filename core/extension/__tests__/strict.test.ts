import { wire } from '../../kernel/schema/schema.ts';
import { refusal, strict } from '../strict.ts';

const counted = wire.document('', { count: wire.number(), name: wire.text() });
const labelled = wire.document('', { labels: wire.map(wire.text()) });

function refused(raw: string, declared: Parameters<typeof strict>[1]): string {
    return refusal(() => strict(raw, declared))?.message ?? '';
}

describe('strict', () => {
    test('a key written twice refuses the document, in any case and in a map, the first wrong value first', () => {
        // Given - a document that writes a key twice, once more in another case, one of a map, and a wrong value first
        const twice = '{"name":"a","name":"b"}';
        const folded = '{"name":"a","Name":"b"}';
        const mapped = '{"labels":{"x":"1","x":"2"}}';
        const wrong = '{"count":"x","count":1}';

        // Then - each is refused, and the type of the first value is said before the key written again
        expect(refused(twice, counted)).toBe('json: the key "name" writes a field written before');
        expect(refused(folded, counted)).toBe('json: the key "Name" writes a field written before');
        expect(refused(mapped, labelled)).toBe('json: the key "x" is written twice');
        expect(refused(wrong, counted)).toBe('json: count holds a text, not a number');
    });
});
