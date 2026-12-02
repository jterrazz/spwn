import { Released, thisMac, writes, writesUnknown } from '../extension.ts';

describe('extension', () => {
    test('a job is the released Spwn own when its label opens with an opening it owns, in any case', () => {
        // Given - what the released Spwn holds on a machine
        const released = new Released({ labels: ['sh.spwn.', 'Com.Spwn.Engine'], tailnet: true });

        // Then - a label that opens with one of its openings is its, whatever the case of either
        expect(
            ['sh.spwn.agent', 'SH.SPWN.vm', 'com.spwn.engine.helper', 'sh.spwnnext.agent', 'spwn'].map(
                (label) => released.owns(label),
            ),
        ).toStrictEqual([true, true, true, false, false]);
        expect([released.tailnet, new Released().owns('sh.spwn.agent')]).toStrictEqual([
            true,
            false,
        ]);
    });

    test('the API gives the steps of the kernel, which say their writes or why they cannot', () => {
        // Given - a step of each kind, built through the API
        const said = writes('write the key', ['git', 'config'], '.gitconfig');
        const unknown = writesUnknown('run the script', ['bash'], 'a script');

        // Then - each says what the kernel's step says
        expect([said.files(), said.sound(), unknown.unknown()]).toStrictEqual([
            ['.gitconfig'],
            undefined,
            ['a script', true],
        ]);
        expect(thisMac).toBe('This Mac');
    });
});
