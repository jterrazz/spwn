import { settled } from '@spwn/test/double';

import { automations } from '../../../extension.ts';
import { cleared, drawn, mac, removals } from '../__setup__/ground.ts';

describe('page', () => {
    afterEach(settled);

    afterAll(cleared);

    test("testARowsRemoveIsMadeOnItsJob: a row's removal targets its label and names its machine", () => {
        // Given - the answer of a list of one failing job
        const answer =
            '{"machine":"mac","automations":[{"label":"com.example.sync","group":"failing","app":"","run":"waiting","pid":0,"exit":78}],"folded":[]}';

        // When - the page is drawn
        const made = removals(drawn(answer));

        // Then - its one removal is made on the job, the machine an argument beside it
        expect(made.map((one) => [one.target, one.arguments])).toStrictEqual([
            ['com.example.sync', { machine: 'mac' }],
        ]);
    });

    test("testThePageOffersRemovalForEveryJobItSaysButSpwnsOwn: one table, a removal for every job but Spwn's own, the folded groups beside", async () => {
        // Given - the list of every job of a Mac, and the list that folds
        const machine = mac().on();
        const [, all] = await machine.command('automations', 'list', '--on', 'mac', '--all');
        const [, folded] = await machine.command('automations', 'list', '--on', 'mac');

        // When - the page is drawn of each
        const made = removals(drawn(all));
        const aside = JSON.stringify(drawn(folded));

        // Then - four removals are offered, none of Spwn's own, each asking the label typed, and the folded groups said
        expect(made.map((one) => [one.target, one.asks])).toStrictEqual(
            [
                'com.example.sync',
                'com.example.gone',
                'com.google.keystone.agent',
                'com.example.backup',
            ].map((label) => [label, { input: 'label', kind: 'name' }]),
        );
        expect(aside).toContain('2 on mac · folded: 1 spwn, 1 known, 1 unknown');
    });

    test('testAutomationsIsHiddenOnALinuxGuest: the extension runs on This Mac and a guest of macOS, whose job manager it reads, never on a guest of Linux, which has none (plan amendment 158)', () => {
        // Given - the extension of Automations

        // Then - it declares the kinds of machine with a job manager it reads
        expect(automations().runsOn).toStrictEqual(['this-mac', 'macos-guest']);
    });
});
