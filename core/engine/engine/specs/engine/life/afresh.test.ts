import type { Job } from '../../../../../extension/concepts.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { background, value, withValue } from '../../../../../kernel/confirmation/context.ts';
import { probe } from '../../../../specs/extensiontest/__setup__/probe.ts';
import { jobsOf } from '../../../internal/application/jobs.ts';

const look = Symbol('the look of the proof');

// invariant: the engine asks the machines once a beat, and an act never trusts that look: it looks again as it acts.
describe('afresh', () => {
    test('a job that acts looks afresh at what it does, where one that reads keeps the look of the beat', async () => {
        // Given - a part with a job that reads and one that acts, on a beat that shares one look
        const looks: unknown[] = [];
        const job = (name: string): Job => ({
            every: 60,
            name,
            run: async (context) => {
                looks.push([name, value(context, look)]);
                await Promise.resolve();
            },
            why: 'the proof reads it',
        });
        const part: Extension = {
            jobs: [job('reads'), { ...job('acts'), acts: { bound: 60 } }],
            name: 'part',
            space: 'machine',
            summary: 'The part of the proof.',
        };
        const jobs = jobsOf(
            [part],
            () => async () => await Promise.resolve(probe().machine),
            {
                switches: {
                    holds: async () => await Promise.resolve(true),
                    turnedOn: async () => await Promise.resolve(true),
                },
                told: async () => await Promise.reject(new Error('asked of no job here')),
            },
            {
                looking: (context, shared = true) =>
                    withValue(context, look, shared ? 'shared' : 'its own'),
                releasing: [],
            },
        );

        // When - each runs on the look of the beat
        for (const one of jobs) {
            await one.run(withValue(background(), look, 'shared'), 'dev', new Date(0));
        }

        // Then - the one that acts was given a look of its own
        expect(looks).toStrictEqual([
            ['reads', 'shared'],
            ['acts', 'its own'],
        ]);
    });
});
