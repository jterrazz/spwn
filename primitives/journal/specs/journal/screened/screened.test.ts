import { managerOutput, recording } from '@spwn/core/kernel/confirmation/context';
import { failed } from '@spwn/core/kernel/failure/failure';
import { from, Mode } from '@spwn/core/kernel/failure/mode';

import { clocked, context } from '../__setup__/acts.ts';

const token = ['sk', 'ant-api03-abcdefghijklmnopqrstuv'].join('-');

describe('screened', () => {
    test('manager streams are screened before storage and bounded per act', async () => {
        // Given - a manager with two streams
        const { journal, shelf } = clocked();
        const act = recording(context);
        managerOutput(act, { output: 'first\nsecond', errors: `warning ${token}` });
        managerOutput(act, { output: 'tail '.repeat(4000) });
        await journal.keep(act, 'plugins.install', undefined);
        const rows = await shelf.all(context);
        const stored = new TextDecoder().decode(rows[0]?.document);
        // Then - the record is bounded and screened
        expect(stored).toContain(String.raw`first\nsecond\nwarning withheld`);
        expect(stored).not.toContain(token);
        expect(stored).toContain('…');
        expect(stored.length).toBeLessThan(16_600);
    });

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
