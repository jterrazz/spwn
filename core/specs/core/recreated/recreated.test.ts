import { settled } from '@spwn/test/double';
import { createHash } from 'node:crypto';

import type { Row } from '../../../kernel/record/record.ts';
import { builtBase } from '../../../machine/image/specs/image/__setup__/images.ts';
import { fleet, released } from '../__setup__/machines.ts';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// value: the id a need this Mac read has, drawn as the needs draw it: from the Mac, the machine, the check and what it
// says.
function needID(machine: string, check: string, says: string): string {
    const drawn = ['This Mac', machine, check, says].join('\u0000');
    return createHash('sha256').update(drawn).digest('hex').slice(0, 8);
}

// value: a clear of the need this Mac read on that machine.
function clearOf(machine: string): readonly [string, string, string] {
    return [
        'findings.cleared',
        needID(machine, 'example.check', 'it is down'),
        `{"kind":"clearance","says":"it is down","from":"This Mac","machine":"${machine}","check":"example.check"}`,
    ];
}

// value: a secret granted to dev and lab, and the need of each this Mac read and the owner cleared.
const planted = [
    clearOf('dev'),
    clearOf('lab'),
    [
        'vault.book',
        'book',
        '{"kind":"vault-book","secrets":[{"name":"token","kind":"token","added":"2026-11-30T00:00:00Z","granted":["dev","lab"]}]}',
    ],
].map(([store, key, document]) => ({
    document: encoder.encode(document),
    key: key ?? '',
    store: store ?? '',
}));

// value: the rows of the stores that name machines inside their documents, each as `<store>/<key>: <document>`.
function named(rows: readonly Row[]): readonly string[] {
    return rows
        .filter((row) => row.store === 'vault.book' || row.store === 'findings.cleared')
        .map((row) => `${row.store}/${row.key}: ${decoder.decode(row.document)}`);
}

afterEach(settled);

// invariant: what the memory keeps of a machine inside a document, a grant of the vault and a need the owner cleared,
// is its creation's too: a machine deleted takes them with it, so one made again under its name holds neither, and
// every other machine keeps its own (FORGET-NAMED-DOCS, plan amendment 206).
describe('recreated', () => {
    afterEach(released);

    test('a machine deleted and made again under its name holds no grant of the vault and no cleared need; lab keeps both', async () => {
        // Given - the core over dev and lab, stopped, the image base, a secret granted to both and a need of each cleared
        const on = await fleet(
            [
                { name: 'dev', running: false, whole: true },
                { name: 'lab', running: false },
                { name: 'base', recorded: false, running: false, whole: true },
            ],
            { guests: { registry: 'base', resizes: true }, planted: [...planted, builtBase()] },
        );
        const before = named(await on.rows());

        // When - dev is deleted, then made again from base under its name
        const deleted = await on.run('machines', 'delete', 'dev', '--confirm', 'dev');
        const made = await on.run('machines', 'create', 'dev', '--image', 'base');
        const after = named(await on.rows());

        // Then - the grant of dev and its clear went with it; lab's stand, and the new dev holds neither
        expect([before.length, deleted[0], deleted[2], made[0], made[2], after]).toStrictEqual([
            3,
            0,
            '',
            0,
            '',
            [
                `findings.cleared/${needID('lab', 'example.check', 'it is down')}: {"kind":"clearance","says":"it is down","from":"This Mac","machine":"lab","check":"example.check"}`,
                'vault.book/book: {"kind":"vault-book","secrets":[{"name":"token","kind":"token","added":"2026-11-30T00:00:00Z","granted":["lab"]}]}',
            ],
        ]);
    });
});
