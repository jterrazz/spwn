import { callingAs } from '@spwn/core/kernel/call/caller';
import { given } from '@spwn/core/kernel/confirmation/confirmation';
import { background } from '@spwn/core/kernel/confirmation/context';

import { logging } from '../answering.ts';
import { guarded, One } from '../guarded.ts';
import type { Guards } from '../guarded.ts';
import { quiet, writeFor } from '../quiet.ts';
import type { Logged } from '../serve.ts';
import { dev, lab } from './support/doored.ts';
import { found } from './support/lasting.ts';
import { failing, settled } from './support/specimens.ts';

// value: a log that keeps its lines, and the time they are written at, which the proof moves.
function book(): { readonly clock: { now: number }; readonly lines: string[]; logged: Logged } {
    const lines: string[] = [];
    const clock = { now: 0 };
    const write = (line: string): void => {
        lines.push(line);
    };
    return { clock, lines, logged: { log: { spoken: new Map(), write }, now: () => clock.now } };
}

// value: a gate that says it refused dev what it is asked, then lets it through.
const gated: Guards['gated'] = (handler, audit) => ({
    invoke: async (...asked) => {
        audit(handler.meta(), 'halt was refused', dev);
        return await handler.invoke(...asked);
    },
    meta: () => handler.meta(),
});

describe('quiet', () => {
    test('a machine fills a few short lines of the log an hour, and the owner all of theirs', () => {
        // Given - a line far longer than a machine may cause
        const { lines, logged } = book();
        const line = { about: 'machines', says: 'x'.repeat(2000) };

        // When - dev causes a thousand, lab one and the owner forty
        for (let time = 0; time < 1000; time += 1) {
            writeFor(dev, logged, line);
        }
        const flooded = lines.length;
        writeFor(lab, logged, line);
        const other = lines.length;
        for (let time = 0; time < 40; time += 1) {
            writeFor(undefined, logged, line);
        }

        // Then - dev has its few, cut short, lab its own, and the owner's are whole
        expect([flooded, other, lines.length]).toStrictEqual([
            quiet.lines,
            quiet.lines + 1,
            quiet.lines + 41,
        ]);
        expect(lines[0]?.length).toBeLessThan(quiet.characters + 64);
        expect(lines.at(-1)).toContain(line.says);
    });

    test('a machine remade under the name of another has its own lines', () => {
        // Given - dev caused all it may
        const { lines, logged } = book();
        for (let time = 0; time <= quiet.lines; time += 1) {
            writeFor(dev, logged, { about: 'machines', says: 'refused' });
        }

        // When - the dev made after it causes one
        const anew = { ...dev, creation: 'dev@20261201T000000Z' };
        writeFor(anew, logged, { about: 'machines', says: 'anew' });

        // Then - it is written
        expect(lines).toHaveLength(quiet.lines + 1);
        expect(lines.at(-1)).toContain('anew');
    });

    test('what was left out is counted once the hour passed', () => {
        // Given - dev went five lines past what it may
        const { clock, lines, logged } = book();
        for (let time = 0; time < quiet.lines + 5; time += 1) {
            writeFor(dev, logged, { about: 'machines', says: 'refused' });
        }

        // When - it causes one more an hour later
        clock.now = quiet.every;
        writeFor(dev, logged, { about: 'machines', says: 'again' });

        // Then - the count comes first, then that line
        expect(lines).toHaveLength(quiet.lines + 2);
        expect(lines.at(-2)).toContain('5 more lines about what dev asked were left out');
        expect(lines.at(-1)).toContain('again');
    });

    test('a call of a machine that fails fills no more of the log than that', async () => {
        // Given - an engine whose act fails, which writes what it refuses and what was asked of it
        const { lines, logged } = book();
        const fails = failing('halt', () => new Error('no'));
        const calls = guarded(new One(), background(), { ...logged, calls: [fails], gated });
        const halt = logging(found(calls, 'specimen.halt'), logged);
        const context = given(callingAs(background(), dev));

        // When - dev asks it a hundred times
        for (let time = 0; time < 100; time += 1) {
            await settled(halt.invoke(context, '{}'));
        }

        // Then - the gate and the answers fill its few lines together
        expect(
            lines.filter((line) => line.includes('dev') || line.includes('halt was')),
        ).toHaveLength(quiet.lines);
    });
});
