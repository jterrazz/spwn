import { recording, recordTarget } from '@spwn/core/kernel/confirmation/context';

import { brokeAct, clocked, context, refusedAct } from '../../../__tests__/journal/acts.ts';
import { lines as store } from '../../../contract/journal.ts';

describe('handed', () => {
    test('a stored line cannot reintroduce a concealed credential when read back', async () => {
        // Given - a row written outside the current journal writer
        const { journal, shelf } = clocked();
        const line = { at: '2026-11-30T12:00:00Z', call: 'machines.delete', outcome: 'failed' };
        const raw = JSON.stringify({
            kind: 'journal-line',
            ...line,
            sentence: 'Auth\u00A0orization: Bearer short-demo',
            target: '?to ken=short-demo',
        });
        await shelf.put(context, store.name, 'one', new TextEncoder().encode(raw));

        // Then - the act survives without either unsafe field
        const read = journal.calls.find((one) => one.meta().name === 'journal.show');
        const answer = await read?.invoke(context, '{}');
        expect(answer).toStrictEqual({ lines: [line], damaged: [] });
    });

    test('a sensitive or misleading target is omitted without losing the act', async () => {
        // Given - targets that are unsafe to repeat
        const { journal, shelf } = clocked();
        for (const target of ['a\nb', 'x'.repeat(65), 'a\u202Eb', `ghp_${'a'.repeat(40)}`]) {
            const act = recording(context, 'machines.delete');
            recordTarget(act, 'machines.delete', target);
            await journal.keep(act, 'machines.delete', refusedAct.of('private'), {
                actor: 'you',
                took: 1,
            });
        }

        // Then - every line carries only the declared reason
        const rows = await shelf.all(context);
        expect(rows).toHaveLength(4);
        const texts = rows.map((row) => new TextDecoder().decode(row.document));
        expect(texts.every((text) => text.includes(refusedAct.when))).toBe(true);
        expect(texts.join('')).not.toContain('target');
        expect(texts.join('')).not.toContain('private');
    });

    test('testALineHoldsNothingTheCallWasHanded', async () => {
        // Given - five acts, each handed what must never be kept: a token, a password, a key, a path, a sign-in page
        const { journal, shelf } = clocked();
        const handed = [
            'a-token-it-was-handed',
            '--password=handed',
            'a-key-it-was-handed',
            'a/path/it/was/handed',
            'https://login.tailscale.com/a/handed',
        ];

        // When - each ends done, refused with a sentence that quotes it, or failed with a cause that is it
        for (const [at, secret] of handed.entries()) {
            const ended = [
                undefined,
                refusedAct.because(secret, new Error(`refused ${secret}`)),
                brokeAct.because(`dev ${secret}`, new Error(secret)),
            ][at % 3];
            await journal.keep(context, 'machine.start', ended);
        }
        const rows = await shelf.all(context);

        // Then - an act is one row of the store, and nothing handed reaches its key or its document
        expect(rows.map((row) => row.store)).toStrictEqual(handed.map(() => store.name));
        const holding = rows.flatMap((row) =>
            handed.filter(
                (secret) =>
                    new TextDecoder().decode(row.document).includes(secret) ||
                    row.key.includes(secret),
            ),
        );
        expect(holding).toStrictEqual([]);
    });
});
