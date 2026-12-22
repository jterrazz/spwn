import { failed, FailureError, refused } from '../failure.ts';
import { Mode } from '../mode.ts';
import { several } from '../several.ts';

const busy = new Mode({ code: 'a.busy', repair: 'wait', type: refused, when: 'it is busy' });
const broke = new Mode({ code: 'a.broke', repair: 'mend it', type: failed, when: 'it broke' });

// value: every field a failure has, those a call answers too, but its subject and the words made of it.
function fieldsOf(one: FailureError) {
    const own = Object.entries(one).filter(
        ([name]) => !['message', 'stack', 'subject'].includes(name),
    );
    return { ...Object.fromEntries(own), said: one.said(), unwrapped: one.unwrap() };
}

describe('several', () => {
    test('every failure is said with why, by the mode of the first that failed rather than one refused', () => {
        // Given - one refused and one that failed for a cause
        const all = [busy.of('lab'), broke.because('dev', new Error('no disk'))];

        // When - they are told as one, and the refused one alone
        const told = several(all, 'lab, dev not done');
        const alone = several([busy.of('lab')], 'dev done, lab not done');

        // Then - the first is the broken mode with both reasons; one alone keeps its own mode and is held as its cause
        expect([told.message, told.repair, alone.message]).toStrictEqual([
            'a.broke: lab, dev not done: it is busy: lab; it broke: dev: no disk',
            'mend it',
            'a.busy: dev done, lab not done: a.busy: lab',
        ]);
    });

    test('what a failure left is added after its subject, its cause and its repair kept', () => {
        // Given - a failure with a cause and one with a repair of its own
        const cause = new Error('no disk');
        const own = new FailureError(broke, 'dev', undefined, { suggestion: 'spwn doctor' });

        // Then - both say more, and nothing they said is lost
        expect([
            broke.because('dev', cause).adding('not tried: lab').message,
            broke.because('dev', cause).adding('not tried: lab').unwrap(),
            own.adding('not tried: lab').repair,
            own.adding('').message,
        ]).toStrictEqual([
            'a.broke: dev; not tried: lab: no disk',
            cause,
            own.repair,
            'a.broke: dev',
        ]);
    });

    test('a failure rebuilt with more to say differs by its subject and its message alone', () => {
        // Given - a failure that holds everything one can: a cause, a repair of its own and the mark of a question
        const cause = new Error('no disk');
        const whole = new FailureError(broke, 'dev', cause, {
            seen: 'doubt:5e1f0c3a5e1f0c3a',
            suggestion: 'spwn doctor',
        });

        // When - it is told with more, twice
        const more = whole.adding('not tried: lab').adding('nor: box');

        // Then - every other field is the one it had, whichever fields a failure has
        expect(more.subject).toBe('dev; not tried: lab; nor: box');
        expect(more.seen).toBe('doubt:5e1f0c3a5e1f0c3a');
        expect(fieldsOf(more)).toStrictEqual(fieldsOf(whole));
    });
});
