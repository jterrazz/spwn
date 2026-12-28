import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { withBegins } from '../../../../../kernel/confirmation/doing.ts';
import { machineOf, projectOf, words } from '../../../__tests__/machinefile/proofs.ts';
import { compose } from '../../../composition.ts';

describe('ended', () => {
    afterEach(settled);

    test('a night says it updates and applies, and a beat with no night to run says nothing', async () => {
        // Given - a machine that follows a file with an hour, and who is told of the acts of a beat
        const project = await projectOf({ 'dev.yaml': 'words: [hello]\n' });
        const part = compose(project.files, [words], undefined);
        const dev = machineOf('dev', part);
        const job = part.jobs?.find((one) => one.name === 'nightly');
        const told: string[] = [];
        const context = withBegins(background(), (acts) => {
            told.push(...acts);
            return () => {
                told.push('ended');
            };
        });
        const follow = ['follow', '--on', 'dev', 'dev.yaml', '--nightly', '03:00'];
        await dev.command('machinefile', ...follow);

        // When - a beat notes the night already passed, and one comes after it, at the hour, and after the night
        const said: string[][] = [];
        for (const time of ['01T12:00', '01T12:01', '02T03:00', '02T03:30']) {
            await job?.run(context, dev, new Date(`2026-12-${time}`));
            said.push(told.splice(0));
        }

        // Then - each beat that had a night to note or to run said it once, and no other said a word
        const acts = ['machinefile.apply', 'machinefile.update', 'ended'];
        expect(said).toStrictEqual([acts, [], acts, []]);
    });
});
