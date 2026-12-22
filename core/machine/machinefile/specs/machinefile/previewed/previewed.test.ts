import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { Foreseeing } from '../../../internal/application/foreseeing.ts';
import { Presses } from '../../../internal/application/presses.ts';
import { unreadOf, unsaid } from '../../../internal/domain/covering.ts';
import type { Foreseen } from '../../../internal/domain/covering.ts';
import { projectOf as doorOf, sourced } from '../../../internal/infrastructure/files/files.ts';
import { projectOf, words } from '../__setup__/proofs.ts';

// value: what a preview keeps that left one thing to the machine, of that kind.
function seen(kind: string): Foreseen {
    return {
        notices: [{ key: 'words', says: 'said before' }],
        sources: [],
        steps: [],
        unknown: [{ key: '', kind, says: 'a thing' }],
    };
}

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
            mark: () => '',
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

    // invariant: whether one press may be offered and whether its plan is covered are one rule.
    test('a preview that left a step unread covers no plan, and a sentence it did not say is named', () => {
        // Given - previews that differ by the kind of what only the machine can say
        const kinds = ['chosen', 'held', 'home', 'target', 'command', 'key', 'script'];

        // Then - the three kinds that leave a step unread are each a difference, and so is a new sentence
        expect(kinds.filter((kind) => unreadOf(seen(kind).unknown).length > 0)).toStrictEqual(
            kinds.filter((kind) => unsaid(seen(kind), [], new Set()).length > 0),
        );
        expect(kinds.filter((kind) => unreadOf(seen(kind).unknown).length > 0)).toStrictEqual([
            'command',
            'key',
            'script',
        ]);
        expect(
            unsaid(
                seen('held'),
                [
                    { key: 'words', says: 'said before' },
                    { key: 'words', says: 'said since' },
                    { key: 'words', says: 'of its image' },
                ],
                new Set(['of its image']),
            ).map((one) => one.says),
        ).toStrictEqual(['words: said since: the preview did not say it']);
    });
});
