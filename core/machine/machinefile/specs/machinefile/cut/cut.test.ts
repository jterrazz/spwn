import { settled } from '@spwn/test/double';

import type { Machine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { defineKey } from '../../../../../extension/key.ts';
import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { writes } from '../../../../../kernel/step/step.ts';
import { compose } from '../../../composition.ts';
import { machineOf, projectOf, refusedOf } from '../__setup__/proofs.ts';
import { repository } from '../__setup__/repository.ts';

// value: a key of the proof whose one step is cut while it runs, as a beat cuts a night past its bound: its carry ends
// the context it was handed while the cut is armed, and counts its runs.
function cutting(): {
    readonly key: ReturnType<typeof defineKey>;
    readonly arm: (cut: (() => void) | undefined) => void;
    readonly runs: () => number;
} {
    let runs = 0;
    let armed: (() => void) | undefined;
    const key = defineKey({
        name: 'cutting',
        wanted: wire.text(),
        items: (wanted: string) => [wanted],
        prepare: async (_context, _machine, wanted) => {
            const step = writes(`say ${wanted ?? ''}`, ['say', wanted ?? '']);
            return await Promise.resolve({
                carry: async () => {
                    runs += 1;
                    if (armed === undefined) {
                        return await Promise.resolve([
                            [{ does: step.does(), output: '' }],
                            undefined,
                        ] as const);
                    }
                    armed();
                    return await Promise.resolve([
                        [],
                        new Error('cutting: cut at its bound'),
                    ] as const);
                },
                removes: [],
                steps: wanted === undefined ? [] : [step],
            });
        },
    });
    return {
        arm: (cut) => {
            armed = cut;
        },
        key,
        runs: () => runs,
    };
}

// value: a time with no offset is this computer's own, as the hour of a nightly update is.
function at(local: string): Date {
    return new Date(local);
}

// value: the beat of the job `nightly` at a time, in the context given; what it threw is the beat's to tell.
async function beat(
    part: Extension,
    machine: Machine,
    when: Date,
    context: Context = background(),
): Promise<void> {
    const nightly = (part.jobs ?? []).find((job) => job.name === 'nightly');
    await nightly?.run(context, machine, when).catch(() => undefined);
}

// invariant: a night is ended only once it ran to its end; one the beat cut at its bound (its context aborted) stays
// begun, and is taken again once, at the next beat of the same night, never a third time (the orchestrator's ruling B1
// for SETUP-L6, 2026-12-15).
describe('cut', () => {
    afterEach(settled);

    test('a night cut before its end is taken again once, at the next beat of the same night, and never a third time', async () => {
        // Given - a machine that follows a file with an hour, whose one step is cut while it runs
        const project = await projectOf();
        const library = repository('cutting: hello\n');
        const cut = cutting();
        const part = compose(project.files, [cut.key], undefined, library);
        const dev = machineOf('dev', part);
        const followed = refusedOf(
            await dev.command(
                'machinefile',
                'follow',
                '--on',
                'dev',
                '@studio/dev',
                '--nightly',
                '03:00',
            ),
        );
        await beat(part, dev, at('2026-12-01T12:00'));

        // When - the night comes and is cut, at its next beat it is cut again, then beats come that night and the next
        const runs = [];
        for (const when of ['2026-12-02T03:00', '2026-12-02T03:01']) {
            const [context, end] = withCancel(background());
            cut.arm(end);
            await beat(part, dev, at(when), context);
            runs.push(cut.runs());
        }
        const [, pending] = await dev.command('machinefile', 'list', '--on', 'dev');
        cut.arm(undefined);
        for (const when of [
            '2026-12-02T03:02',
            '2026-12-02T09:00',
            '2026-12-03T03:00',
            '2026-12-03T03:01',
        ]) {
            await beat(part, dev, at(when));
            runs.push(cut.runs());
        }

        // Then - the cut night ran twice, never a third time that night, and the next night ran once, to its end
        expect(pending).toContain('The second attempt has not finished');
        expect(pending).toContain('by day');
        expect([followed, runs]).toStrictEqual(['', [1, 2, 2, 2, 3, 3]]);
    });

    test('a night cut once and taken again runs to its end at the next beat, and is ended', async () => {
        // Given - a machine that follows a file with an hour, whose one step is cut the first time it runs
        const project = await projectOf();
        const library = repository('cutting: hello\n');
        const cut = cutting();
        const part = compose(project.files, [cut.key], undefined, library);
        const dev = machineOf('dev', part);
        refusedOf(
            await dev.command(
                'machinefile',
                'follow',
                '--on',
                'dev',
                '@studio/dev',
                '--nightly',
                '03:00',
            ),
        );
        await beat(part, dev, at('2026-12-01T12:00'));

        // When - the night is cut, then beats come with nothing cut
        const [context, end] = withCancel(background());
        cut.arm(end);
        await beat(part, dev, at('2026-12-02T03:00'), context);
        cut.arm(undefined);
        const runs = [];
        for (const when of ['2026-12-02T03:01', '2026-12-02T03:02']) {
            await beat(part, dev, at(when));
            runs.push(cut.runs());
        }

        // Then - it ran again once, at the next beat, and not after it ended
        expect(runs).toStrictEqual([2, 2]);
    });
});
