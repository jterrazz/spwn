import { wire } from '@spwn/core/kernel/schema/schema';

import { askedUnanswered, askings, judgedAskings } from '../__setup__/lines.ts';
import { refusedCalls, writtenInputs } from '../__setup__/written.ts';

// value: the deep line of vault.remove, past its yes.
const deep = '{"call":"vault.remove","input":{"secret":"deploy"},"confirmed":true}';

// value: the shallow refusal, the yes not given.
const shallow = '{"failure":{"code":"confirmation.needed"}}\n';

// value: an oracle that refuses the deep line with a code, and every other line shallow.
function refusingWith(code: string): (line: string) => string {
    return (line) => (line === deep ? `{"failure":{"code":"${code}"}}\n` : shallow);
}

// value: an oracle that answers the deep line.
function answering(line: string): string {
    return line === deep ? '{"answer":{"removed":"deploy"}}\n' : shallow;
}

describe('written', () => {
    test('a call refused.txt lists is compared on its deep refusal by the code written, and a line the oracle answers is stale', () => {
        // Given - the deep line of vault.remove, its built input refused shallow, the oracle telling the code written, another code, then an answer
        const { asked } = askings('vault.remove', wire.document('', { secret: wire.text() }), {
            lines: [],
            refusals: [deep],
            written: [],
        });
        const expected = new Map([[deep, 'vault.unknown']]);
        const held = judgedAskings('vault.remove', asked, refusingWith('vault.unknown'), expected);
        const moved = judgedAskings('vault.remove', asked, refusingWith('vault.kept'), expected);
        const stale = judgedAskings('vault.remove', asked, answering, expected);

        // Then - held, the refusal is the line compared on and the layer holds it compared; another deep code, or an answer, is named
        expect([
            held.differences,
            held.asked.map((one) => one.kind),
            askedUnanswered(['vault.remove'], new Map([['vault.remove', held.asked]])),
        ]).toStrictEqual([[], ['refusal', 'unaccepted', 'refused'], []]);
        expect([moved.differences, stale.differences]).toStrictEqual([
            [
                `refused.txt expects vault.unknown of ${deep}, and the oracle told {"failure":{"code":"vault.kept"}}`,
            ],
            [
                `refused.txt writes ${deep} as refused, and the oracle answers it: {"answer":{"removed":"deploy"}}`,
            ],
        ]);
    });

    test('refused.txt is read whole: a line asked, its code and why, or the line is refused', () => {
        // Given - a sound line carrying its yes, a line with no reason, and one whose code is no code
        const read = refusedCalls(
            'vault.remove {"secret":"deploy"} confirmed | vault.unknown | none kept\nneeds.fix {"id":"x"} | findings.no-need\nneeds.show {"id":"x"} | none | why\n',
        );

        // Then - the sound line read with the line it asks, the two others refused by their line
        expect([[...read.calls], read.refused]).toStrictEqual([
            [['vault.remove', [{ call: 'vault.remove', code: 'vault.unknown', line: deep }]]],
            [
                'refused.txt:2: `needs.fix {"id":"x"} | findings.no-need` is no `<call> <input> | <code> | <why>`',
                'refused.txt:3: `needs.show {"id":"x"} | none | why` is no `<call> <input> | <code> | <why>`',
            ],
        ]);
    });

    test('a line written by hand carries the word typed and the yes beside its input, as the oracle wire asks them', () => {
        // Given - the reset with its word, and a line with both marks
        const read = writtenInputs(
            'memory.reset {} typed=reset\nvault.remove {"secret":"a b"} confirmed typed=a\n',
        );

        // Then - each line asked as both engines read it
        expect([[...read.lines], read.refused]).toStrictEqual([
            [
                ['memory.reset', ['{"call":"memory.reset","input":{},"typed":"reset"}']],
                [
                    'vault.remove',
                    [
                        '{"call":"vault.remove","input":{"secret":"a b"},"confirmed":true,"typed":"a"}',
                    ],
                ],
            ],
            [],
        ]);
    });

    test('a line written by hand may ask the plan of an act, which ends nothing, as the oracle wire asks it', () => {
        // Given - the quit asked for its plan
        const read = writtenInputs('engine.quit {} confirmed planned\n');

        // Then - the line carries the yes and the plan
        expect([[...read.lines], read.refused]).toStrictEqual([
            [
                [
                    'engine.quit',
                    ['{"call":"engine.quit","input":{},"confirmed":true,"planned":true}'],
                ],
            ],
            [],
        ]);
    });
});
