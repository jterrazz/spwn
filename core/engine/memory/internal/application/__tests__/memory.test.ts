import { background } from '../../../../../kernel/confirmation/context.ts';
import { held as failure } from '../../../../../kernel/failure/failure.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { declare, kept as keeps, refillable } from '../../../../../kernel/record/record.ts';
import { Document, label, object, required, string } from '../../../../../kernel/schema/schema.ts';
import { closed, noStore } from '../../../contract/memory.ts';
import { Held } from '../held.ts';
import { Memory } from '../memory.ts';

const context = background();
const encoder = new TextEncoder();

const says = required(string(), 'what it says', label);

const described = new Document({
    address: 'docs/reference/probe.md',
    kind: 'probe',
    root: object('a probe', 'one thing it says', { says }),
});

const kept = declare('probe.kept', keeps, described);
const seen = declare('probe.seen', refillable, described);
const mirrored = declare('probe.mirror', refillable, described);

function planted(): Memory {
    const shelf = inProcess();
    for (const store of [kept.name, seen.name, mirrored.name, 'probe.undeclared']) {
        shelf.plant(store, 'a', encoder.encode(store));
    }
    return new Memory([kept, seen, mirrored], shelf);
}

// value: the code of the failure an act threw, empty when it threw none.
async function code(act: () => Promise<unknown>): Promise<string> {
    try {
        await act();
    } catch (error) {
        return failure(error)?.mode.code ?? `not a failure: ${String(error)}`;
    }
    return '';
}

// value: the rows a dump printed, of one store or, for none named, of every store.
async function dumped(memory: Memory, store = ''): Promise<unknown> {
    const dump = await memory.dump(context, { store });
    return dump.rows;
}

describe('memory', () => {
    test('testADumpPrintsEveryRowOrTheRowsOfOneDeclaredStore', async () => {
        // Given - a memory holding one row in each of three declared stores and one undeclared
        const memory = planted();

        // When - it is dumped whole, then one declared store, then one no brick declares
        const whole = await dumped(memory);
        const one = await dumped(memory, kept.name);
        const undeclared = await code(async () => await dumped(memory, 'probe.undeclared'));

        // Then - the dump prints every row, or the rows of one declared store, and refuses the store none declares
        expect(whole).toStrictEqual([
            { document: 'probe.kept', key: 'a', store: 'probe.kept' },
            { document: 'probe.mirror', key: 'a', store: 'probe.mirror' },
            { document: 'probe.seen', key: 'a', store: 'probe.seen' },
            { document: 'probe.undeclared', key: 'a', store: 'probe.undeclared' },
        ]);
        expect(one).toStrictEqual([{ document: 'probe.kept', key: 'a', store: 'probe.kept' }]);
        expect(undeclared).toBe(noStore.code);
    });

    test('testAResetEmptiesWhatTheProgramFillsAgainAndNothingElse', async () => {
        // Given - the same memory
        const memory = planted();

        // When - it is reset
        const reset = await memory.reset(context, { fresh: '', record: '' });
        const left = await dumped(memory);

        // Then - it emptied the stores the program fills again, by name, and nothing else
        expect(reset.emptied).toStrictEqual(['probe.mirror', 'probe.seen']);
        expect(left).toStrictEqual([
            { document: 'probe.kept', key: 'a', store: 'probe.kept' },
            { document: 'probe.undeclared', key: 'a', store: 'probe.undeclared' },
        ]);
    });

    test('testEveryCallIsRefusedAsClosedUntilTheEngineHoldsTheMemory', async () => {
        // Given - a memory whose shelf is held by nothing yet
        const held = new Held();
        const memory = new Memory([seen], held);
        const before = [
            await code(async () => await held.keys(context, seen.name)),
            await code(async () => await dumped(memory)),
            await code(async () => await memory.reset(context, { fresh: '', record: '' })),
        ];

        // When - the engine holds a shelf, then lets it go
        const shelf = inProcess();
        shelf.plant(seen.name, 'a', encoder.encode('seen'));
        held.hold(shelf);
        const during = await dumped(memory);
        const keys = await held.keys(context, seen.name);
        held.hold(undefined);
        const after = await code(async () => await dumped(memory));

        // Then - each call is refused as closed before and after, and answers while it is held
        expect(before).toStrictEqual([closed.code, closed.code, closed.code]);
        expect(keys).toStrictEqual(['a']);
        expect(during).toStrictEqual([{ document: 'seen', key: 'a', store: 'probe.seen' }]);
        expect(after).toBe(closed.code);
    });
});
