import { createHash } from 'node:crypto';

import { givenPrivately, hold, known, marker, sameInput, Value } from '../value.ts';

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

    test('two inputs share a mark when their bytes are the same, and the mark is no sum anyone else can take', () => {
        // Given - a short secret held twice, another, and the plain sum of the first
        const [one, twin, other] = ['7391', '7391', '7392'].map((said) =>
            hold('', new TextEncoder().encode(said)),
        );
        const sum = createHash('sha256').update('7391').digest('hex');

        // Then - alike only for the same bytes, never the sum, and none for no input
        expect([
            sameInput(one, twin),
            sameInput(one, other),
            sameInput(one, undefined),
        ]).toStrictEqual([true, false, false]);
        expect(one?.mark()).not.toBe(sum);
        expect([
            hold('', undefined).mark(),
            sameInput(hold('', undefined), undefined),
        ]).toStrictEqual(['', true]);
    });

    test('another process marks the same input otherwise', () => {
        // Given - the mark of an input, here and in a process of its own
        const at = new URL('../value.ts', import.meta.url).pathname;
        const code = `import { hold } from '${at}'; process.stdout.write(hold('', Buffer.from('7391')).mark());`;
        const there = Bun.spawnSync([process.execPath, '-e', code]).stdout.toString();

        // Then - two marks of one length that are not the same
        const here = hold('', Buffer.from('7391')).mark();
        expect(there).toHaveLength(here.length);
        expect(there).not.toBe(here);
    });

    test('an input a person is shown whole keeps its mark from one process to the next, and a secret does not', () => {
        // Given - one text, as a secret and as an input that is none
        const said = Buffer.from('7391');

        // Then - the second alone is marked by a sum anyone can take, and lasts
        expect(known(said).mark()).toBe(createHash('sha256').update('7391').digest('hex'));
        expect(
            [known(said), hold('', said), hold('', undefined)].map((one) => one.lasting()),
        ).toStrictEqual([true, false, true]);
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
