import { ending, givenPrivately, hold, known, marker, sameInput, Value } from '../value.ts';

const plain = 'hunter2-the-plain-text';
const bytes = new TextEncoder().encode(plain);

// value: every form a value is printed in, each handed to a printer as a caller that does not know it holds a secret
// hands it: inspected, as text, in a template, as JSON, alone and inside a record, a list and a map.
function printed(v: Value): readonly string[] {
    const forms: readonly unknown[] = [v, { shown: v }, [v], new Map([['k', v]]), new Set([v])];
    return forms.flatMap((form) => [
        Bun.inspect(form),
        Bun.inspect(form, { depth: 8 }),
        String(form),
        JSON.stringify(
            form instanceof Map ? Object.fromEntries(form) : form instanceof Set ? [...form] : form,
        ),
        new Error(`apply: ${String(form)}`).message,
    ]);
}

const hex = Buffer.from(plain).toString('hex');
const listed = [...bytes].join(',');

describe('value', () => {
    test('testAValueNeverPrintsOrMarshalsInClear', () => {
        // Given - a value held under a name, and one held under none
        const values = [hold('vault:agent-password', bytes), hold('', bytes)];

        // Then - no printer shows its bytes, as text, as hex or as numbers, and each shows the name or the marker
        const leaked = values
            .flatMap((v) => printed(v))
            .filter((s) => s.includes(plain) || s.includes(hex) || s.includes(listed));
        expect(leaked).toStrictEqual([]);
        const held = hold('vault:agent-password', bytes);
        expect(`${String(held)} ${JSON.stringify(held)} ${Bun.inspect(held)}`).toBe(
            'vault:agent-password "vault:agent-password" secret.Value("vault:agent-password")',
        );
        expect([held.toString(), String(held), [held].join('')]).toStrictEqual([
            'vault:agent-password',
            'vault:agent-password',
            'vault:agent-password',
        ]);
        expect(JSON.stringify(hold('', bytes))).toBe('"withheld"');
    });

    test('testAValueOpensOnlyThroughReveal', () => {
        // Given - a value held, and what Reveal returned, changed after
        const v = hold('vault:x', bytes);
        const got = v.reveal();
        const first = new TextDecoder().decode(got);
        got?.set([88], 0);

        // Then - it opened whole, the change touched nothing held, and only a held value is not empty
        expect(first).toBe(plain);
        expect(new TextDecoder().decode(v.reveal())).toBe(plain);
        expect([
            new Value().reveal(),
            new Value().empty(),
            hold('x', new Uint8Array()).empty(),
            v.empty(),
        ]).toStrictEqual([undefined, true, true, false]);
    });

    test('testAValueIsNeverReadFromADocument', () => {
        // Given - a value that holds a secret, read from a document and from a text that hold another
        const fromDocument = hold('vault:x', bytes);
        fromDocument.unmarshalJSON(`"${plain}"`);
        const fromText = hold('vault:x', bytes);
        fromText.unmarshalText(plain);

        // Then - each holds nothing and says the marker
        expect([fromDocument.empty(), JSON.stringify(fromDocument)]).toStrictEqual([
            true,
            '"withheld"',
        ]);
        expect([fromText.empty(), fromText.toString()]).toStrictEqual([true, marker]);
    });

    test('a value wiped holds nothing and keeps its name', () => {
        // Given - a value that holds a secret, opened once
        const value = hold('token', bytes);
        const copy = value.reveal();

        // When - it is wiped
        value.wipe();

        // Then - it opens to nothing under its name, and the copy handed out is its holder's
        expect([value.reveal(), value.empty(), String(value)]).toStrictEqual([
            undefined,
            true,
            'token',
        ]);
        expect(copy).toStrictEqual(bytes);
    });

    test('a value keeps the bytes of a Buffer once whoever handed it overwrites it', () => {
        // Given - the bytes of a native addon, a Buffer, whose own slice is a view of it
        const handed = Buffer.from('typed');

        // When - they are held, then overwritten
        const value = hold('token', handed);
        handed.fill(0);

        // Then - the value opens to what was handed
        expect(new TextDecoder().decode(value.reveal())).toBe('typed');
    });

    test('two inputs are the same when their bytes are, none and an empty one alike', () => {
        // Given - a short secret held twice, two others, one of its length and one longer
        const [one, twin, other, longer] = ['7391', '7391', '7392', '73910'].map((said) =>
            hold('', new TextEncoder().encode(said)),
        );

        // Then - alike only for the same bytes
        expect([
            sameInput(one, twin),
            sameInput(one, other),
            sameInput(one, longer),
            sameInput(one, undefined),
            sameInput(hold('', undefined), undefined),
        ]).toStrictEqual([true, false, false, false, true]);
    });

    test('a digest ends with its engine once one of its inputs is a secret', () => {
        // Given - one text, as a secret and as an input a person is shown whole
        const said = Buffer.from('7391');

        // Then - the secret alone does not last
        expect(
            [known(said), hold('', said), hold('', undefined)].map((one) => one.lasting()),
        ).toStrictEqual([true, false, true]);
        expect([
            ending([known(said), undefined]),
            ending([known(said), hold('', said)]),
        ]).toStrictEqual([false, true]);
    });

    test('a command handed an input says so and never what it holds', () => {
        // Given - a command with an input, an empty one and none
        const said = [hold('', bytes), hold('', undefined), undefined].map((one) =>
            givenPrivately('curl -K -', one),
        );

        // Then - the first alone says it
        expect(said).toStrictEqual([
            'curl -K - (its input given privately)',
            'curl -K -',
            'curl -K -',
        ]);
    });
});
