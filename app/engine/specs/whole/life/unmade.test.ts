import { readFileSync, writeFileSync } from 'node:fs';

import { endedWithin, soon, unmade } from '../__setup__/homes.ts';
import { call, madeByHand } from '../__setup__/life.ts';
import { codeOf, heldPast, operationsIn, pullHeld, pulls } from './__setup__/pulled.ts';

afterAll(async () => {
    await unmade();
});

// invariant: a delete of a machine whose make still runs cancels that make first, never leaves it to run on without
// its record, and a make touches only the record its own claim wrote (plan amendment 179, long-actions-e-results.md
// REFUSE 1 and 2), on the built engine.
describe('unmade', () => {
    test('testADeleteDuringAMakeCancelsIt: a not-made machine deleted while its make follows a pull ends that pull, and made again from base is kept whole', async () => {
        // Given - a marked home whose engine's own `tart` holds its pull of macos, and a make of dev from it
        const { engine, opening, place, runs } = await pullHeld();
        const making = call(
            place,
            '{"call":"machines.create","input":{"name":"dev","image":"macos"}}',
        );
        const pulled = await soon(() => pulls(runs) > 0);

        // When - the not-made dev is deleted, and dev is made again from base
        const deleted = await call(
            place,
            '{"call":"machines.delete","input":{"name":"dev"},"confirmed":true,"typed":"dev"}',
        );
        const again = await call(
            place,
            '{"call":"machines.create","input":{"name":"dev","image":"base"}}',
        );
        const first = await Promise.race([making, heldPast(10_000)]);
        const fetched = await soon(async () =>
            operationsIn(await call(place, '{"call":"operations.list","input":{}}')).includes(
                'images.update cancelled',
            ),
        );
        const listed = await call(place, '{"call":"machines.list","input":{}}');
        const operations = await call(place, '{"call":"operations.list","input":{}}');
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - the delete cancelled the first make and its pull; the second dev is listed, and no tart run deleted it
        expect([
            opening,
            pulled,
            deleted,
            again,
            codeOf(first),
            fetched,
            listed.includes('{"id":"dev","name":"dev","state":"stopped"'),
            operationsIn(operations).includes('machines.create cancelled'),
            readFileSync(runs, 'utf8').includes('delete dev'),
            ended,
        ]).toStrictEqual([
            true,
            true,
            '{"answer":{"id":"dev","name":"dev"}}',
            madeByHand,
            'engine.cancelled',
            true,
            true,
            true,
            false,
            0,
        ]);
    }, 60_000);

    test('testNoActOnAMachineBeingMadeIsSaidDone: each act that names a machine whose make still runs is refused as not made yet, and the make goes on to its end', async () => {
        // Given - an engine whose own `tart` holds its pull of macos, and a make of dev from it
        const { engine, place, release, runs } = await pullHeld();
        const making = call(
            place,
            '{"call":"machines.create","input":{"name":"dev","image":"macos"}}',
        );
        const pulled = await soon(() => pulls(runs) > 0);

        // When - every act on a machine is asked of dev, then the pull is let go
        const refused: string[] = [];
        for (const line of [
            '{"call":"machines.stop","input":{"machine":"dev"},"confirmed":true}',
            '{"call":"machines.restart","input":{"machine":"dev"},"confirmed":true}',
            '{"call":"machines.start","input":{"name":"dev"}}',
            '{"call":"machines.exec","input":{"machine":"dev","command":["true"]}}',
            '{"call":"machines.edit","input":{"machine":"dev","name":"other"}}',
            '{"call":"machines.edit","input":{"machine":"dev","memory":"8G"}}',
            '{"call":"machines.keep","input":{"machine":"dev"}}',
        ]) {
            refused.push(codeOf(await call(place, line)));
        }
        writeFileSync(release, '');
        const made = await making;
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - none was said done, and dev is made under its own name
        expect({ ended, made: made.slice(0, 53), pulled, refused }).toStrictEqual({
            ended: 0,
            made: '{"answer":{"id":"dev","name":"dev","state":"stopped",',
            pulled: true,
            refused: Array.from({ length: 7 }, () => 'machine.unmade'),
        });
    }, 60_000);
});
