import { settled } from '@spwn/test/double';

import { held } from '../../../kernel/failure/failure.ts';
import { pinned } from '../../../machine/image/__tests__/image/images.ts';
import { own, store } from '../../../machine/image/composition.ts';
import { written as image } from '../../../machine/image/internal/infrastructure/own/record.ts';
import { released } from '../__setup__/machines.ts';
import { completed, context, id, made, setup } from './__setup__/ownership.ts';

async function replaced() {
    // Given - a bench disappears between two ordinary listings
    const proof = await setup();
    await proof.inspect();

    // When - list the gap, fetch a replacement and inspect it again after restart
    await proof.opened.delete(context, id);
    const gap = await proof.list();
    proof.advance();
    await proof.opened.fetch(context, id, pinned);
    const first = [await proof.inspect(), await proof.remove(), await proof.state()];
    proof.restart();
    await proof.inspect();
    proof.advance();
    const later = [await proof.inspect(), await proof.remove(), await proof.state()];
    const kept = [false, false, [[id], made, undefined, []]];

    // Then - neither the new guest nor its record inherits the old cleanup permission
    expect([gap, first, later]).toStrictEqual([[], kept, kept]);
}

async function missing() {
    // Given - the first inspection finds no guest
    const proof = await setup(false);
    const initial = await proof.inspect();
    proof.advance();

    // When - fetch the missing name and inspect it before and after restart
    await proof.opened.fetch(context, id, pinned);
    const first = await proof.inspect();
    proof.advance();
    const later = await proof.inspect();
    proof.restart();
    await proof.inspect();
    proof.advance();

    // Then - a newly fetched guest cannot age from the earlier gap even after restart
    expect([
        initial,
        first,
        later,
        await proof.inspect(),
        await proof.remove(),
        await proof.state(),
    ]).toStrictEqual([false, false, false, false, false, [[id], made, undefined, []]]);
}

async function vanished() {
    // Given - a bench has aged long enough for cleanup
    const proof = await setup();
    await proof.inspect();
    proof.advance();
    const ready = await proof.inspect();

    // When - move it away at the final check and then return it
    await proof.opened.rename(context, id, 'another');
    const absent = await proof.remove();
    await proof.opened.rename(context, 'another', id);
    proof.advance();

    // Then - the failed final check retires the earlier observation permanently
    expect([
        ready,
        absent,
        await proof.inspect(),
        await proof.remove(),
        await proof.state(),
    ]).toStrictEqual([true, false, false, false, [[id], made, undefined, []]]);
}

async function mismatch() {
    // Given - an eligible guest name can also be spelled in uppercase
    const proof = await setup();
    await proof.inspect();
    proof.advance();
    const ready = await proof.inspect();

    // When - change the casing during inspection and restore it
    await proof.opened.rename(context, id, 'MACOS');
    const changed = await proof.inspect();
    await proof.opened.rename(context, 'MACOS', id);
    proof.advance();
    const later = await proof.inspect();

    // Then - a case-insensitive match cannot recover the old removal permission
    expect([ready, changed, later, await proof.remove(), await proof.state()]).toStrictEqual([
        true,
        false,
        false,
        false,
        [[id], made, undefined, []],
    ]);
}

async function fetched() {
    // Given - a guest was approved for cleanup before its deletion was interrupted
    const proof = await setup();
    await proof.inspect();
    proof.advance();
    const ready = await proof.inspect();

    // When - delete the old guest, update the image and retry the old cleanup
    await proof.opened.delete(context, id);
    const update = own(proof.given).find((handler) => handler.meta().name === 'images.update');
    if (!update) {
        throw new Error('missing update');
    }
    await update.invoke(context, '{"image":"macos"}');
    const before = await proof.state();
    const eligible = await proof.inspect();
    const deleted = await proof.remove();
    const intact = [[id], made, id, []];

    // Then - the replacement image survives cleanup with its own record
    expect([ready, before, eligible, deleted, await proof.state()]).toStrictEqual([
        true,
        intact,
        false,
        false,
        intact,
    ]);
}

async function interrupted() {
    // Given - a manual or automatic removal can be interrupted
    const results = [];
    for (const manual of [true, false]) {
        const proof = await setup();
        await proof.inspect();
        proof.advance();
        const erase = proof.opened.delete.bind(proof.opened);
        Object.assign(proof.opened, {
            delete: async (...args: Parameters<typeof erase>) => {
                await erase(...args);
                throw new Error('interrupted after guest removal');
            },
        });
        const attempted = manual ? proof.manual() : proof.remove();
        await attempted.catch(() => undefined);
        const absent = await proof.state();
        proof.restart();
        await proof.opened.fetch(context, id, pinned);
        await proof.inspect();
        proof.advance();
        results.push([absent, await proof.inspect(), await proof.state()]);
    }
    const protectedGuest = [[[], made, undefined, []], false, [[id], made, undefined, []]];

    // Then - the evidence for the deleted guest never authorizes removal of its successor
    expect(results).toStrictEqual([protectedGuest, protectedGuest]);
}

async function damaged() {
    // Given - the image record is malformed or belongs to a different guest
    const results = [];
    for (const document of [
        new TextEncoder().encode('{}'),
        image({ name: id, fetched: '', source: pinned }),
    ]) {
        const proof = await setup();
        await proof.inspect();
        proof.advance();
        await proof.given.shelf.put(context, store.name, 'other', document);
        const blocked = await proof
            .inspect()
            .then(() => false)
            .catch(() => true);
        results.push([blocked, await proof.remove(), await proof.state()]);
    }
    const kept = [true, false, [[id], made, undefined, []]];

    // Then - inspection and removal fail without losing the guest or its record
    expect(results).toStrictEqual([kept, kept]);
}

async function competing() {
    // Given - an image claim can appear between inspection and deletion
    const decisions = [];
    for (const fetchedAt of ['', completed]) {
        const proof = await setup();
        await proof.inspect();
        proof.advance();
        const ready = await proof.inspect();
        await proof.images.put(
            context,
            id,
            image({ name: id, fetched: fetchedAt, source: pinned }),
        );
        const deleted = await proof.remove();
        decisions.push([ready, deleted, await proof.inspect(), await proof.state()]);
    }
    const kept = [true, false, false, [[id], made, id, []]];

    // Then - both pending and completed fetches protect the image and invalidate earlier permission
    expect(decisions).toStrictEqual([kept, kept]);
}

// value: the night's proof alone: a guest that took the name is never offered, whatever its record still grants.
async function unproven() {
    // Given - a throwaway guest has already been inspected
    const proof = await setup();
    await proof.inspect();

    // When - replace it with an image under the same name
    await proof.opened.delete(context, id);
    await proof.opened.fetch(context, id, pinned);
    const seen = await proof.look();

    // Then - the replacement is ineligible for automatic removal
    expect(seen).toMatchObject({ eligible: false, manual: true, stopped: false });
}

// value: the permission alone: once a night met another guest, the first one back under its name is proved again and
// still never offered, however long it stays.
async function withdrawn() {
    // Given - a guest was eligible before it was renamed
    const proof = await setup();
    await proof.inspect();

    // When - inspect it under another name and bring it back
    await proof.opened.rename(context, id, 'another');
    await proof.inspect();
    await proof.opened.rename(context, 'another', id);
    const back = await proof.look();
    proof.advance();
    const later = await proof.look();
    const kept = { eligible: false, manual: false, stopped: true };

    // Then - returning to the old name cannot restore permission even after another day
    expect(back).toMatchObject({ ...kept, completed: '' });
    expect(later).toMatchObject(kept);
    const removed = await proof.remove();
    expect(removed).toBe(false);
}

async function departed() {
    // Given - a bench has a tracked guest
    const proof = await setup();
    await proof.inspect();

    // When - rename the guest, lose access to its identity and finally confirm it is gone
    await proof.opened.rename(context, id, 'another');
    const renamed = [await proof.night(), await proof.remove(), await proof.state()];
    await proof.opened.delete(context, 'another');
    const { bearer } = proof.technology;
    Object.assign(proof.technology, {
        bearer: async () => await Promise.reject(new Error('no answer')),
    });
    const unread = [await proof.night(), await proof.remove(), await proof.state()];
    Object.assign(proof.technology, { bearer });
    const gone = [await proof.night(), await proof.remove(), await proof.state()];

    // Then - only verified absence allows the old record to be forgotten
    expect([renamed, unread, gone]).toStrictEqual([
        [{ gone: false, manual: true }, false, [['another'], made, undefined, []]],
        [{ gone: false, manual: true }, false, [[], made, undefined, []]],
        [
            { gone: true, manual: false },
            true,
            [[], undefined, undefined, [`${id}@20261201T040000Z`]],
        ],
    ]);
}

async function known() {
    // Given - a tracked guest is replaced by another under the same name
    const proof = await setup();
    const before = await proof.another();

    // When - replace the guest, restart and try the old removal
    await proof.opened.delete(context, id);
    await proof.opened.fetch(context, id, pinned);
    const after = await proof.another();
    proof.restart();
    const later = await proof.another();
    const refused = await proof
        .manual()
        .then(() => undefined)
        .catch(held);

    // Then - the new identity remains visible after restart and the old delete is refused
    expect([before, after, later]).toStrictEqual([false, true, true]);
    expect([refused?.mode.code, await proof.state()]).toStrictEqual([
        'machine.not-ours',
        [[id], made, undefined, []],
    ]);
}

afterEach(settled);
describe('ownership', () => {
    afterEach(released);

    test(
        'a guest missing only during ordinary listing confers no age on its replacement',
        replaced,
    );

    test('a guest that took the name of a throwaway is not proved, and is never offered', unproven);

    test('a permission withdrawn by a night is never given back to the first guest', withdrawn);

    test('a night forgets a throwaway only once its guest is known to be gone', departed);

    test('a night that found another guest leaves a delete able to tell it is another', known);

    test('damaged or mismatched image records stop inspection and removal', damaged);

    test('a missing guest cannot confer its age on a new guest even across restart', missing);

    test('absence at final validation retires the observation', vanished);

    test('a folded match cannot restore evidence for a guest', mismatch);

    test('an interrupted removal cannot leave evidence for a new guest', interrupted);

    test(
        'an interrupted deletion followed by images.update cannot delete the replacement image',
        fetched,
    );

    test(
        'an image claim between inspection and removal protects even an unfinished fetch',
        competing,
    );
});
