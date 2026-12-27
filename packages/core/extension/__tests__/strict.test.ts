import { describe as described, wire } from '../../kernel/schema/schema.ts';
import { refusal, strict } from '../strict.ts';

const counted = wire.document('', { count: wire.number(), name: wire.text() });
const labelled = wire.document('', { labels: wire.map(wire.text()) });

function refused(raw: string, declared: Parameters<typeof strict>[1]): string {
    return refusal(() => strict(raw, declared))?.message ?? '';
}

function answered(raw: string, declared: Parameters<typeof strict>[1]): string {
    return refused(raw, declared) || JSON.stringify(strict(raw, declared));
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

    test('a number is read as the Go type of its field reads it: an int, a uint or a float64', () => {
        // Given - a count declared as each of the three, and what Go's decoder answered of each document (go 1.27.3)
        const forms = {
            float: wire.document('', { count: wire.number() }),
            integer: wire.document('', { count: wire.integer() }),
            unsigned: wire.document('', { count: wire.unsigned() }),
        };
        const counting = (form: keyof typeof forms, count: string): string =>
            answered(`{"count":${count}}`, forms[form]);
        const whole = 'json: count holds a number, not a whole number';

        // Then - an int refuses a fraction, an exponent and `1.0`, and takes a negative; a uint refuses a negative
        expect(
            ['1.5', '1e3', '1.0', '-1', '12'].map((one) => counting('integer', one)),
        ).toStrictEqual([whole, whole, whole, '{"count":-1}', '{"count":12}']);
        expect(['-1', '1e2', '1.5', '7'].map((one) => counting('unsigned', one))).toStrictEqual([
            `${whole} from 0`,
            `${whole} from 0`,
            `${whole} from 0`,
            '{"count":7}',
        ]);

        // Then - a float64 takes a fraction, an exponent and a negative, and refuses what no float64 holds
        expect(['1.5', '1e300', '-1', '1e400'].map((one) => counting('float', one))).toStrictEqual([
            '{"count":1.5}',
            '{"count":1e+300}',
            '{"count":-1}',
            'json: count holds a number, not a number',
        ]);

        // Then - the three are described as the number Go's describer reads, and a whole number past 2^53 is refused
        expect([
            described(forms.integer),
            described(forms.unsigned),
            counting('integer', '9007199254740993'),
        ]).toStrictEqual([described(forms.float), described(forms.float), whole]);
    });

    test('an instant is one RFC 3339 gives, each part in its range, as time.Time reads it', () => {
        // Given - a document that holds an instant, and the instants Go's time.Time answered (go 1.27.3)
        const stamped = wire.document('', { at: wire.instant() });
        const refusing = 'json: at holds a text that is no instant of RFC 3339';
        const given = [
            '2026-13-45T99:99:99Z',
            '2026-02-30T10:00:00Z',
            '2025-02-29T00:00:00Z',
            '1900-02-29T00:00:00Z',
            '2026-02-28T24:00:00Z',
            '2026-02-28T10:60:00Z',
            '2026-02-28T23:59:60Z',
            '2026-02-28T10:00:00+25:00',
            '2026-02-28T10:00:00+00:61',
            '2026-02-28T10:00:00z',
            '2026-02-28T10:00:00+0100',
            '2026-1-01T00:00:00Z',
            '2026-02-28T10:00:00.Z',
            ' 2026-02-28T10:00:00Z',
        ];
        const read = [
            '2024-02-29T00:00:00Z',
            '2000-02-29T00:00:00Z',
            '2026-02-28T1:00:00Z',
            '2026-02-28T10:00:00+24:01',
            '2026-02-28T10:00:00-00:00',
            '2026-02-28T10:00:00,5Z',
            '2026-02-28T10:00:00.1234567890123456789Z',
        ];
        const hold = (at: string): string => answered(JSON.stringify({ at }), stamped);

        // Then - each instant out of its range or written otherwise is refused, and each one Go reads is read
        expect(given.map((one) => hold(one))).toStrictEqual(given.map(() => refusing));
        expect(read.map((one) => hold(one))).toStrictEqual(
            read.map((one) => JSON.stringify({ at: one })),
        );
    });

    test('a closed list of words reads one of its words alone', () => {
        // Given - a document whose mark is one of two words, and a union written under the word of its variant
        const marked = wire.document('', { mark: wire.words('confirm', 'warn') });
        const plain = wire.document('', { size: wire.number() });
        const union = wire.document('', { by: wire.variants('kind', { plain }) });

        // Then - a word of the list is read, any other text is refused in a sentence naming the list, and the union reads
        expect(
            ['{"mark":"warn"}', '{"mark":"zzz"}', '{"mark":""}', '{"mark":3}', '{}'].map((raw) =>
                answered(raw, marked),
            ),
        ).toStrictEqual([
            '{"mark":"warn"}',
            'json: mark holds "zzz", which is none of confirm, warn',
            'json: mark holds "", which is none of confirm, warn',
            'json: mark holds a number, not a text',
            '{"mark":""}',
        ]);
        expect(answered('{"by":{"kind":"plain","size":2}}', union)).toBe(
            '{"by":{"kind":"plain","size":2}}',
        );
    });
});
