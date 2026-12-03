import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import type { Kind } from '../../../extension/concepts.ts';
import { background } from '../../../kernel/confirmation/context.ts';
import { noFolder } from '../../system/contract/errors.ts';
import { entries } from '../host.ts';
import { door } from './__setup__/files.adapter.ts';

const root = resolve(import.meta.dir, '../../../..');

// value: the oracle's module, the Go of the rework under `__legacy__/go`.
const oracle = join(root, '__legacy__/go');

// value: the test the differential lays over the oracle's host, which reads each entry by `Entries` itself.
const laid = join(oracle, 'specs/port/entries/testdata/entries_test.go');

type Case = { readonly bytes: Uint8Array; readonly kind: string; readonly name: string };

type Answer = { readonly error: string; readonly written: string };

const encoder = new TextEncoder();

// value: a document written for the proof, of the kind `probe`, named for what it holds.
function written(name: string, text: string): Case {
    return { bytes: encoder.encode(text), kind: 'probe', name };
}

// value: the documents that say each value go-yaml reads, and each refusal of an entry.
const documents: readonly Case[] = [
    written('hex', 'kind: probe\nn: 0x1F\n'),
    written('octal-leading-zero', 'kind: probe\nn: 017\n'),
    written('not-octal', 'kind: probe\nn: 08\n'),
    written('octal-signed', 'kind: probe\nn: -0o17\n'),
    written('binary', 'kind: probe\nn: 0b101\n'),
    written('binary-signed', 'kind: probe\nn: -0b101\n'),
    written('underscored', 'kind: probe\nn: 1_000\n'),
    written('int64-high', 'kind: probe\nn: 9223372036854775807\n'),
    written('uint64', 'kind: probe\nn: 9223372036854775808\n'),
    written('past-uint64', 'kind: probe\nn: 18446744073709551616\n'),
    written('past-int64-low', 'kind: probe\nn: -9223372036854775809\n'),
    written('plus', 'kind: probe\nn: +12\n'),
    written('float', 'kind: probe\nn: 1.5\n'),
    written('float-whole', 'kind: probe\nn: 2.0\n'),
    written('negative-zero', 'kind: probe\nn: -0.0\n'),
    written('int-negative-zero', 'kind: probe\nn: -0\n'),
    written('dot-float', 'kind: probe\nn: .5\n'),
    written('large-float', 'kind: probe\nn: 1e21\n'),
    written('small-float', 'kind: probe\nn: 1.0e-7\n'),
    written('float-range', 'kind: probe\nn: 1e400\n'),
    written('infinite', 'kind: probe\nn: .inf\n'),
    written('negative-infinite', 'kind: probe\nn: -.Inf\n'),
    written('not-a-number', 'kind: probe\nn: .nan\n'),
    written('yes-no', 'kind: probe\na: true\nb: False\nc: TRUE\n'),
    written('words-of-yaml-1-1', 'kind: probe\na: yes\nb: on\nc: n\nd: Off\n'),
    written('nothing', 'kind: probe\na: ~\nb: null\nc:\nd: NULL\n'),
    written('timestamp', 'kind: probe\nat: 2001-12-14\nwhen: 2001-12-14t21:59:43.10-05:00\n'),
    written(
        'timestamps',
        'kind: probe\na: 2001-1-2T3:4:5Z\nb: 2001-12-14 21:59:43.123456789012\nc: 2001-12-14T21:59:43,5+00:00\nd: 2004-02-29\ne: "2001-12-14"\nf: 2001-12-14T21:59:43\ng: 2001-12-14 21:59:43 Z\n',
    ),
    written(
        'not-timestamps',
        'kind: probe\na: 2001-02-29\nb: 2001-13-01\nc: 2001-12-14T24:00:00Z\nd: 201-12-14\ne: 2001-12-14T21:59:60Z\n',
    ),
    written('timestamp-zone-24', 'kind: probe\na: 2001-12-14T21:59:43+24:00\n'),
    written(
        'timestamp-zone-minutes',
        'kind: probe\na: 2001-12-14T21:59:43-05:30\nb: 2001-12-14T21:59:43+05:60\n',
    ),
    written('timestamp-tagged', 'kind: probe\na: !!timestamp 2001-12-14\nb: !!str 2001-12-14\n'),
    written('key-kinds', 'kind: probe\n~: a\n1.50: b\n0x10: c\n'),
    written('key-nested-null', 'kind: probe\nm: {null: d}\n'),
    written('key-nested-false', 'kind: probe\nm: {false: e}\n'),
    written('key-nested-float', 'kind: probe\nm: {1.50: b, 1e3: c}\n'),
    written('key-nested-hex', 'kind: probe\nm: {0x10: c, a: 1}\n'),
    written('key-nested-quoted', "kind: probe\nm: {'0x10': c, 16: d}\n"),
    written('key-in-list', 'kind: probe\nl: [{2: x}]\n'),
    written('key-twice-as-number', 'kind: probe\nm: {16: a, 0x10: b}\n'),
    written('key-top-null-only', 'kind: probe\n~: a\nnull: b\n'),
    written('nested-deep', `kind: probe\na: ${'['.repeat(300)}${']'.repeat(300)}\n`),
    written(
        'timestamp-two-spaces',
        'kind: probe\na: 2001-12-14  21:59:43\nb: 2001-12-14   21:59:43.5\n',
    ),
    written(
        'key-nested-timestamp',
        'kind: probe\nm: {2001-12-14: x, a: y}\nl: [{2001-12-14 21:59:43: z}]\n',
    ),
    written('key-top-timestamp', 'kind: probe\n2001-12-14: x\n'),
    written('tag-binary', 'kind: probe\na: !!binary aGVsbG8=\n'),
    written('tag-binary-bad', 'kind: probe\na: !!binary "@@@"\n'),
    written('tag-float-big', 'kind: probe\na: !!float 9007199254740993\n'),
    written('tag-int-fraction', 'kind: probe\na: !!int 1.5\n'),
    written('tag-null-text', 'kind: probe\na: !!null x\n'),
    written('tag-bool', 'kind: probe\na: !!bool yes\n'),
    written('tag-key-nested', 'kind: probe\nm: {!!int 7: x}\n'),
    written('tag-key-top', 'kind: probe\n!!str a: 1\n'),
    written('quoted', 'kind: probe\na: "1"\nb: \'true\'\nc: "a\\tb"\n'),
    written('escaped', 'kind: probe\nsays: "<&> \\u2028 \\u00e9"\n'),
    written('tagged', 'kind: probe\na: !!str 12\nb: !!float 1\n'),
    written('lists', 'kind: probe\nl: [1, a, true, null, 1.5]\nm:\n  - x: 1\n  - []\n'),
    written('maps', 'kind: probe\nm: {b: 1, a: {c: [x]}}\nz: {}\n'),
    written('block', 'kind: probe\nsays: |\n  two\n  lines\nfolded: >\n  one\n  line\n'),
    written('unicode-keys', 'kind: probe\né: 1\nZ: 2\na: 3\n'),
    written('key-number', 'kind: probe\n1: x\n'),
    written('key-yes-no', 'kind: probe\ntrue: x\n'),
    written('key-nested-number', 'kind: probe\nm: {1: x}\n'),
    written('named', 'kind: probe\nname: other\n'),
    written('no-kind', 'says: hello\n'),
    written('other-kind', 'kind: other\n'),
    written('kind-number', 'kind: 1\n'),
    written('empty', ''),
    written('only-nothing', '~\n'),
    written('top-list', '- kind\n'),
    written('top-text', 'kind\n'),
    written('twice', 'kind: probe\na: 1\na: 2\n'),
    written('unreadable', 'kind: probe\na: [\n'),
    written('quoted-key-number', "kind: probe\n'1': x\n"),
    written('anchor', 'kind: probe\na: &x 1\nb: *x\n'),
    written('merge', 'kind: probe\nbase: &b {x: 1}\nm:\n  <<: *b\n'),
    written('second-document', 'kind: probe\n---\nkind: probe\n'),
];

// value: what the port refuses and the oracle reads, each a row of `specs/port/divergences.md`, "The host's entries":
// an anchor, an alias, a merge key and a second document, which the strict tree refuses in every file, and an explicit
// tag on a scalar, which the port refuses whatever it tags.
const diverging = new Set([
    'anchor',
    'merge',
    'second-document',
    'tagged',
    'timestamp-tagged',
    'tag-binary',
    'tag-float-big',
    'tag-key-nested',
    'tag-key-top',
    'nested-deep',
]);

// value: the refusals whose words are the host's own, said alike by both.
const owned = [
    'it does not declare its own kind',
    '`name` is no key of an entry: it is named by its file, so remove the line',
];

// value: every entry of the repository's stores, under `store/` and each extension's, read as the kind it declares.
function stores(): readonly Case[] {
    const found: Case[] = [];
    const shelves = [
        join(root, 'store'),
        ...readdirSync(join(root, 'extensions'), { withFileTypes: true })
            .filter((one) => one.isDirectory())
            .map((one) => join(root, 'extensions', one.name, 'store'))
            .filter((shelf) => existsSync(shelf)),
    ];
    for (const shelf of shelves) {
        const under = readdirSync(shelf, { withFileTypes: true });
        const files = [
            ...under,
            ...under
                .filter((one) => one.isDirectory() && one.name !== 'node_modules')
                .flatMap((one) =>
                    readdirSync(join(shelf, one.name), { recursive: true, withFileTypes: true }),
                ),
        ].filter((one) => one.isFile() && one.name.endsWith('.yaml') && one.name !== 'zone.yaml');
        for (const file of files) {
            const bytes = readFileSync(join(file.parentPath, file.name));
            const kind = /^kind: (?<kind>\S+)$/mu.exec(bytes.toString())?.groups?.kind ?? 'none';
            found.push({ bytes, kind, name: file.name.slice(0, -'.yaml'.length) });
        }
    }
    return found;
}

// value: what the oracle answered for each case, by `Entries` laid over its host.
function oracleOf(cases: readonly Case[]): readonly [readonly Answer[], string] {
    const folder = mkdtempSync(join(tmpdir(), 'host-entries-'));
    const given = join(folder, 'given.jsonl');
    const out = join(folder, 'answered.jsonl');
    const overlay = join(folder, 'overlay.json');
    writeFileSync(
        given,
        cases
            .map((one) =>
                JSON.stringify({
                    base64: Buffer.from(one.bytes).toString('base64'),
                    kind: one.kind,
                    name: one.name,
                }),
            )
            .join('\n'),
    );
    writeFileSync(
        overlay,
        JSON.stringify({
            Replace: { [join(oracle, 'core/engine/host/port_entries_test.go')]: laid },
        }),
    );
    const ran = Bun.spawnSync(
        [
            'env',
            'GOWORK=off',
            'go',
            'test',
            '-count=1',
            '-overlay',
            overlay,
            '-run',
            '^TestPortEntries$',
            './core/engine/host',
            '-args',
            `-port.given=${given}`,
            `-port.out=${out}`,
        ],
        { cwd: oracle },
    );
    const answers =
        ran.exitCode === 0
            ? readFileSync(out, 'utf8')
                  .split('\n')
                  .filter((line) => line !== '')
                  .map((line): Answer => {
                      const parsed: unknown = JSON.parse(line);
                      return typeof parsed === 'object' &&
                          parsed !== null &&
                          'written' in parsed &&
                          'error' in parsed
                          ? { error: String(parsed.error), written: String(parsed.written) }
                          : { error: 'no answer', written: '' };
                  })
            : [];
    rmSync(folder, { force: true, recursive: true });
    return [answers, ran.exitCode === 0 ? '' : ran.stdout.toString() + ran.stderr.toString()];
}

async function portOf(one: Case): Promise<Answer> {
    const kind: Kind = {
        accepts: () => undefined,
        name: one.kind,
        shipped: new Map([[`${one.name}.yaml`, one.bytes]]),
    };
    try {
        const read = await entries(background(), kind, undefined);
        return { error: '', written: read.map((found) => found.document).join('') };
    } catch (error) {
        return { error: error instanceof Error ? error.message : String(error), written: '' };
    }
}

// value: how the port's answer differs from the oracle's, or nothing: the same document, or a refusal by both, in the
// same words when they are the host's own; a refusal of the port alone where a row of the divergences says so.
function differs(one: Case, go: Answer, port: Answer): string {
    if (diverging.has(one.name)) {
        return go.error === '' && port.error !== ''
            ? ''
            : `${one.name}: the divergence no longer holds: Go ${JSON.stringify(go)}, TypeScript ${JSON.stringify(port)}`;
    }
    const words = owned.find((said) => go.error.endsWith(said));
    const alike =
        go.error === ''
            ? port.error === '' && port.written === go.written
            : port.error !== '' && (words === undefined || port.error.endsWith(words));
    return alike ? '' : `${one.name}: Go ${JSON.stringify(go)}, TypeScript ${JSON.stringify(port)}`;
}

function sayingOf(says: string): Uint8Array {
    return encoder.encode(`kind: probe\nsays: ${says}\n`);
}

// value: a kind of the proof, with the files its extension ships, that accepts what `accepts` lets through.
function probing(
    shipped: readonly (readonly [string, Uint8Array])[],
    accepts: Kind['accepts'] = () => undefined,
): Kind {
    return { accepts, name: 'probe', shipped: new Map(shipped) };
}

async function failureOf(promise: Promise<unknown>): Promise<string> {
    try {
        await promise;
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

describe('entries', () => {
    test('the entries of the project and of the extension are one list by name, the project read through its door, and the files that are no entry are none', async () => {
        // Given - a project with an entry and a text file, and an extension that ships one entry and a folder's file
        const project = door({
            list: async () => await Promise.resolve(['mine.yaml', 'notes.txt']),
            read: async (_context, name) =>
                await Promise.resolve({
                    bytes: sayingOf(name),
                    owner: 0,
                    seen: { sum: '', there: true },
                }),
        });
        const kind = probing([
            ['theirs.yaml', sayingOf('shipped')],
            ['folder/inner.yaml', sayingOf('inner')],
        ]);

        // When - they are listed, and listed again with no door to a project
        const both = await entries(background(), kind, project);
        const shipped = await entries(background(), kind, undefined);

        // Then - the project's entry and the shipped one are sorted together, and the shipped alone is the one
        expect(both.map((one) => one.name)).toStrictEqual(['mine', 'theirs']);
        expect(both[0]?.document).toContain('store/probe/mine.yaml');
        expect(shipped.map((one) => one.name)).toStrictEqual(['theirs']);
    });

    test('a project with no folder of the kind has no entry of its own, and any other failure of its door is answered', async () => {
        // Given - a door that says there is no folder, and one that fails otherwise
        const kind = probing([['theirs.yaml', sayingOf('shipped')]]);
        const missing = door({
            list: async (_context, folder) => await Promise.reject(noFolder.of(folder)),
        });
        const broken = door({
            list: async () => await Promise.reject(new Error('the door is shut')),
        });

        // When - each is asked for the entries
        const none = await entries(background(), kind, missing);
        const refused = await failureOf(entries(background(), kind, broken));

        // Then - the first answers the shipped entry alone, the second its failure
        expect(none.map((one) => one.name)).toStrictEqual(['theirs']);
        expect(refused).toBe('the door is shut');
    });

    test('an entry of the project under the name of one the extension ships, one the door cannot read, and one its kind refuses are each named by their file', async () => {
        // Given - a project whose door reads a file of a shipped name and fails on another, and a kind that refuses what says `no`
        const project = door({
            list: async () => await Promise.resolve(['theirs.yaml']),
            read: async () =>
                await Promise.resolve({
                    bytes: sayingOf('mine'),
                    owner: 0,
                    seen: { sum: '', there: true },
                }),
        });
        const unread = door({
            list: async () => await Promise.resolve(['cut.yaml']),
            read: async () => await Promise.reject(new Error('the file is gone')),
        });
        const shipped = probing([['theirs.yaml', sayingOf('shipped')]]);
        const refusing = probing([['no.yaml', sayingOf('no')]], (document) =>
            document.includes('"no"') ? new Error('the kind says no') : undefined,
        );

        // When - each is listed
        const twice = await failureOf(entries(background(), shipped, project));
        const gone = await failureOf(entries(background(), shipped, unread));
        const said = await failureOf(entries(background(), refusing, undefined));

        // Then - each failure names the file it is about
        expect(twice).toBe(
            'store/probe/theirs.yaml: the extension ships an entry of that name, and nothing replaces one by its name: give yours another',
        );
        expect(gone).toBe('store/probe/cut.yaml: the file is gone');
        expect(said).toBe('store/probe/no.yaml: the kind says no');
    });

    test('the port reads every entry of the stores, and each document of the proof, as go-yaml and Go read them', async () => {
        // Given - the stores' entries and the documents of the proof, each read by the oracle's `Entries`
        const cases = [...stores(), ...documents];
        const [answers, broke] = oracleOf(cases);

        // When - the port reads each
        const ported = await Promise.all(cases.map(async (one) => await portOf(one)));

        // Then - each is read alike
        expect(broke).toBe('');
        expect(answers).toHaveLength(cases.length);
        const none = { error: 'none', written: '' };
        expect(
            cases
                .map((one, at) => differs(one, answers[at] ?? none, ported[at] ?? none))
                .filter((said) => said !== ''),
        ).toStrictEqual([]);
    }, 300_000);
});
