import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { declare, kept } from '../../../../../kernel/record/record.ts';
import { Document, label, object, required, string } from '../../../../../kernel/schema/schema.ts';
import { noRecord, readable } from '../../../contract/memory.ts';
import { asideStore } from '../../../internal/application/aside.ts';
import { Memory } from '../../../internal/application/memory.ts';

const context = background();
const encoder = new TextEncoder();
const whole = encoder.encode('{"kind":"probe","says":"hello"}');
const broken = encoder.encode('{"kind":"probe","says":7}');

const text = string();
const says = required(text, 'what it says', label);

const store = declare(
    'probe.alone',
    kept,
    new Document({
        address: 'docs/reference/probe.md',
        kind: 'probe',
        root: object('a probe', 'one thing it says', { says }),
    }),
);

// value: a memory of one record that reads and one that does not, each judged by its store's own description.
function planted() {
    const shelf = inProcess();
    shelf.plant(store.name, 'broken', broken);
    shelf.plant(store.name, 'whole', whole);
    return { memory: new Memory([store], shelf, undefined, [{ store: store.name }]), shelf };
}

describe('aside', () => {
    test('a healthy record is never called damaged, nor set aside', async () => {
        // Given - a healthy record beside a damaged one
        const { memory, shelf } = planted();

        // When - the damaged ones are listed, and the healthy one is asked out of the way
        const damaged = await memory.damaged(context);
        const refused = await memory
            .reset(context, { fresh: '', record: 'probe.alone/whole' })
            .catch((error: unknown) => held(error)?.mode.code);
        const rows = await shelf.list(context, store.name);

        // Then - only the damaged one is named, and both are where they were
        expect(damaged.map((one) => one.record)).toStrictEqual(['probe.alone/broken']);
        expect(refused).toBe(readable.code);
        expect(rows.map((row) => row.key)).toStrictEqual(['broken', 'whole']);
    });

    test('a record written again since it was judged stays where it is, and nothing is set aside', async () => {
        // Given - a damaged record that is written whole between its judgement and its move
        const { shelf } = planted();
        const rekey = shelf.rekey.bind(shelf);
        shelf.rekey = async (...asked) => {
            await shelf.put(context, store.name, 'broken', whole);
            await rekey(...asked);
        };
        const memory = new Memory([store], shelf, undefined, [{ store: store.name }]);

        // When - it is asked out of the way
        const refused = await memory
            .reset(context, { fresh: '', record: 'probe.alone/broken' })
            .catch((error: unknown) => held(error)?.mode.code);
        const [now] = await shelf.get(context, store.name, 'broken');
        const aside = await shelf.list(context, asideStore);

        // Then - it is refused, and the record holds what was written last
        expect(refused).toBe(noRecord.code);
        expect([now, aside]).toStrictEqual([whole, []]);
    });
});
