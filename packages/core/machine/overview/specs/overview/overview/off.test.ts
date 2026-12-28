import { settled } from '@spwn/test/double';

import { newMachine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import { marshal } from '../../../../../kernel/call/json.ts';
import { compose } from '../../../composition.ts';
import { overview } from '../../../internal/infrastructure/page/overview.ts';

afterEach(settled);

const noNeed = async () => await Promise.resolve([]);
const isStopped = async () => await Promise.resolve(true);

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

    test('a machine that is stopped has no line: a load of when it ran is never read, and its page says it is stopped', async () => {
        // Given - a page that still says the load of when dev ran, and dev stopped
        let asked = 0;
        const activity = {
            answers: 'activity.read',
            brief: async () => {
                asked += 1;
                return await Promise.resolve('7% busy');
            },
            icon: 'grid',
            id: 'activity',
            order: 1,
            pattern: 'dashboard',
            title: 'Activity',
        } as const;
        const dev = newMachine('dev', compose(noNeed, [activity], isStopped));

        // When - it is read whole, then briefed, and its page is drawn
        const [, read] = await dev.command('overview', 'read', '--on', 'dev');
        const [, brief] = await dev.command('overview', 'brief', '--on', 'dev');
        const page = marshal(overview(read));

        // Then - neither has a line, both say it is stopped, and no page was asked
        expect([asked, read, brief]).toStrictEqual([
            0,
            '{"machine":"dev","needs":[],"lines":[],"stopped":true}\n',
            '{"machine":"dev","lines":[],"stopped":true}\n',
        ]);
        expect(page).toContain('"none":"dev is stopped, so nothing is read of it."');
    });
});
