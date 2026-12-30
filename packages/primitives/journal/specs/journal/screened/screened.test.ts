import { Program } from '@spwn/core/kernel/command/command';
import { managerOutput, recording } from '@spwn/core/kernel/confirmation/context';
import { failed } from '@spwn/core/kernel/failure/failure';
import { from, Mode } from '@spwn/core/kernel/failure/mode';

import { brokeAct, clocked, context } from '../../../__tests__/journal/acts.ts';

const token = ['sk', 'ant-api03-abcdefghijklmnopqrstuv'].join('-');

async function screenedOutput(): Promise<void> {
    // Given - a manager writes multiple streams including sensitive and oversized output
    const { journal, shelf } = clocked();
    const act = recording(context);
    managerOutput(act, { output: 'first\nsecond', errors: `warning ${token}` });
    managerOutput(act, { output: 'tail '.repeat(4000) });
    await journal.keep(act, 'plugins.install', undefined);
    const rows = await shelf.all(context);
    const stored = new TextDecoder().decode(rows[0]?.document);

    // Then - the saved text preserves safe lines, omits the private value and marks truncation
    expect(stored).toContain(String.raw`first\u000asecond\u000awarning withheld`);
    expect(stored).not.toContain(token);
    expect(stored).toContain('…');
    expect(stored.length).toBeLessThan(16_600);
}

async function multiline(): Promise<void> {
    // Given - a failed action wrote a sensitive header followed by another line
    const { journal, shelf } = clocked();
    const act = recording(context);
    managerOutput(act, {
        output: `Authorization: Bearer ${token}\nnext diagnostic`,
        errors: `?token=${token}\nlast diagnostic`,
    });

    // When - save the failed action and read the journal through the command
    await journal.keep(act, 'machine.start', brokeAct.of('dev'));
    const stored = await shelf.all(context);
    const bytes = new TextDecoder().decode(stored[0]?.document);
    const [exit, shown] = await new Program({ calls: journal.calls, name: 'spwn' }).told(context, [
        'journal',
        'show',
    ]);

    // Then - the stored entry and the command output retain the failure without the sensitive text
    expect(exit).toBe(0);
    expect([bytes, shown].some((text) => text.includes(token))).toBe(false);
    expect(JSON.parse(bytes)).toStrictEqual({
        kind: 'journal-line',
        at: '2026-11-30T12:00:00Z',
        call: 'machine.start',
        outcome: 'failed',
        failure: 'machine.start-failed',
        sentence: 'it did not start',
        output: 'Manager output withheld for safety.',
    });
    expect(JSON.parse(shown)).toStrictEqual({
        damaged: [],
        lines: [
            {
                at: '2026-11-30T12:00:00Z',
                call: 'machine.start',
                outcome: 'failed',
                failure: 'machine.start-failed',
                sentence: 'it did not start',
                output: 'Manager output withheld for safety.',
            },
        ],
    });
}

async function largeJournal(): Promise<void> {
    // Given - a hundred actions have enough manager output to overflow a reply
    const { journal, shelf } = clocked();
    const output = '\u0001'.repeat(16_384);
    const act = recording(context);
    managerOutput(act, { output });
    for (let i = 0; i < 100; i += 1) {
        await journal.keep(act, i === 0 ? 'machine.start' : 'machine.stop', undefined);
    }

    // When - request the complete journal and compare it with the first saved entry
    const [exit, shown] = await new Program({ calls: journal.calls, name: 'spwn' }).told(context, [
        'journal',
        'show',
    ]);
    const stored = await shelf.all(context);
    const first = new TextDecoder().decode(stored[0]?.document);
    const read: unknown = JSON.parse(shown);

    // Then - every action remains visible, omissions are explicit and the original bytes stay stored
    expect(read).toMatchObject({ damaged: [] });
    expect(new TextEncoder().encode(shown).length).toBeLessThan(8 * 1024 * 1024);
    expect([
        exit,
        shown.match(/"outcome":"done"/gu)?.length,
        first.includes(JSON.stringify(output)),
        shown.endsWith(`${JSON.stringify(output)}}],"damaged":[]}\n`),
    ]).toStrictEqual([0, 100, true, true]);
    expect(shown).toContain(
        '"call":"machine.start","outcome":"done","output":"Manager output omitted to fit this reply."',
    );
}

describe('screened', () => {
    test('a screened header followed by another line never loses the failed act', multiline);

    test(
        'large replies keep all acts and identify omitted output without changing storage',
        largeJournal,
        30_000,
    );

    test('manager streams are screened before storage and bounded per act', screenedOutput);

    test('a word that holds a secret is refused before it is written, and nothing is kept', async () => {
        // Given - a call named as a secret is shaped, and a failure whose code is one, both within the form of a word
        const { journal, shelf } = clocked();
        const leaking = new Mode({
            code: `${token}.start`,
            repair: 'none',
            type: failed,
            when: 'it leaks',
        });

        // When - each act ends and is kept
        const named = await journal
            .keep(context, `${token}.start`, undefined)
            .catch((error: unknown) => from(error).mode.code);
        const coded = await journal
            .keep(context, 'machine.start', leaking.of('dev'))
            .catch((error: unknown) => from(error).mode.code);
        const rows = await shelf.all(context);

        // Then - each is refused as unfit, and the memory holds no row
        expect([named, coded]).toStrictEqual(['record.unfit', 'record.unfit']);
        expect(rows).toStrictEqual([]);
    });
});
