import { settled } from '@spwn/test/double';

import { newMachine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import { compose } from '../../../composition.ts';

afterEach(settled);

describe('off', () => {
    test('the brief of an extension that is off, or whose switch cannot be read, is never asked', async () => {
        // Given - three pages that say a line: one on, one off, one whose switch cannot be read
        const asked: string[] = [];
        const page = (id: string, on: () => Promise<boolean>) =>
            ({
                answers: `${id}.read`,
                brief: async () => {
                    asked.push(id);
                    return await Promise.resolve(`${id} says`);
                },
                icon: 'grid',
                id,
                on,
                order: 1,
                pattern: 'dashboard',
                title: id,
            }) as const;
        const pages = [
            page('lamp', async () => await Promise.resolve(true)),
            page('blind', async () => await Promise.resolve(false)),
            page('door', async () => await Promise.reject(new Error('the switch is damaged'))),
        ];
        const dev = newMachine('dev', compose(undefined, pages));

        // When - the overview is briefed
        const [exit, said] = await dev.command('overview', 'brief', '--on', 'dev');

        // Then - the one on alone is asked, the one off says nothing, and the one unread says why
        expect(asked).toStrictEqual(['lamp']);
        expect([exit, said]).toStrictEqual([
            0,
            '{"machine":"dev","lines":[{"page":"lamp","title":"lamp","says":"lamp says"},{"page":"door","title":"door","says":"could not be read: the switch is damaged"}]}\n',
        ]);
    });
});
