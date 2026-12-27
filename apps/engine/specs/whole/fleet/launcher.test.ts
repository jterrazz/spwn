import { readdirSync } from 'node:fs';
import { join } from 'node:path';

import { endedWithin, unmade } from '../__setup__/homes.ts';
import { keptBy, openedOver, said, started } from './__setup__/fleet.ts';

// value: the jobs the store holds, by the name a person asks each with.
const jobs = readdirSync(join(import.meta.dir, '../../../../../store/machines/machinefiles'))
    .filter((file) => file.endsWith('.yaml'))
    .map((file) => `@spwn/${file.replace('.yaml', '')}`);

describe('launcher', () => {
    afterAll(async () => {
        await unmade();
    });

    // invariant: a job of the store is for Linux alone: a machine of macOS is refused it before anything is laid there,
    // by a sentence that says what to make instead.
    test('every job of the store is refused on a macOS machine before anything is laid, and the refusal says to make a Linux machine', async () => {
        // Given - a running macOS machine
        const { engine, place, state } = await openedOver('macos');
        await started(place);
        const before = keptBy(state).ran.length;

        // When - each job is checked and planned for it, and planned for any Mac
        const answers = jobs.flatMap((job) =>
            [
                ['machinefile', 'validate', job, '--on', 'dev'],
                ['machinefile', 'plan', job, '--on', 'dev'],
                ['machinefile', 'preview', job, '--system', 'macos'],
            ].map((words) => {
                const { exit, stderr } = said(place, words);
                const helps = /on macos, as it is for Linux alone: make a Linux machine for it/u;
                return [...words, exit, helps.test(stderr)].join(' ');
            }),
        );

        // Then - every one is refused with the sentence, and the guest ran no program that installs
        expect(answers).toStrictEqual(
            jobs.flatMap((job) => [
                `machinefile validate ${job} --on dev 2 true`,
                `machinefile plan ${job} --on dev 2 true`,
                `machinefile preview ${job} --system macos 2 true`,
            ]),
        );
        expect(jobs).toHaveLength(5);
        const ran = keptBy(state).ran.slice(before);
        expect(ran.filter((line) => /curl|install|\bsh\b/u.test(line))).toStrictEqual([]);
        await engine.stdin.end();
        await endedWithin(engine);
    }, 120_000);
});
