import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { Foreseeing } from '../../../internal/application/foreseeing.ts';
import { Presses } from '../../../internal/application/presses.ts';
import { projectOf as doorOf, sourced } from '../../../internal/infrastructure/files/files.ts';
import { projectOf, words } from '../__setup__/proofs.ts';

describe('previewed', () => {
    afterEach(settled);

    test('a preview for a system Spwn makes no machine of is refused before any guest is thought of', async () => {
        // Given - a file, and what a preview is read with, whose blank guest counts each time it is asked for
        const project = await projectOf({ Machinefile: 'words: [hi]\n' });
        let asked = 0;
        const foreseen = new Foreseeing(sourced(doorOf(project.files), undefined), [words], {
            blank: () => {
                asked += 1;
                throw new Error('a guest was asked for');
            },
            creation: async () => await Promise.resolve('one'),
            now: () => new Date(0),
            presses: new Presses(),
            told: async () => await Promise.reject(new Error('a machine was asked')),
            unchosen: 'chosen-at-install',
        });

        // When - it is previewed for a system none is made of
        const refused = await foreseen
            .preview(background(), {
                arch: '',
                machinefile: 'Machinefile',
                release: '',
                system: 'windows',
            })
            .then(
                () => undefined,
                (error: unknown) => held(error),
            );

        // Then - its own mode says it, and no guest was asked for
        expect([refused?.mode.code, refused?.subject, asked]).toStrictEqual([
            'machinefile.no-target',
            'windows',
            0,
        ]);
    });
});
