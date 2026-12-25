import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { unreachable } from '../../../../host/host.ts';
import { lifeCalls } from '../../../internal/application/life.ts';
import type { Job, Machines } from '../../../internal/application/life.ts';

// value: machines where any is found, none listed, and none stopped.
const reachable: Machines = {
    locate: async (_context, machine) => await Promise.resolve(machine),
    names: async () => await Promise.resolve([]),
    stop: async () => await Promise.resolve(false),
};

// value: a job that records it ran, and fails when it is told to.
function job(ran: string[], name: string, fails: boolean): Job {
    return {
        every: 60,
        name,
        run: async () => {
            ran.push(name);
            await Promise.resolve();
            if (fails) {
                throw new Error(`${name} could not run`);
            }
        },
    };
}

async function beaten(
    jobs: readonly Job[],
    machines: Machines,
): Promise<readonly [exit: number, refused: string]> {
    const calls = lifeCalls({ clock: { now: () => new Date(0) }, pid: 41 }, { jobs, machines });
    const [exit, , refused] = await new Program({ calls, name: 'spwn' }).told(background(), [
        'engine',
        'beat',
        'dev',
    ]);
    return [exit, refused];
}

describe('beat', () => {
    test('a beat runs every job, then fails in the words of the first that failed, engine.job-failed', async () => {
        // Given - three jobs on a machine found, the first and the last failing
        const ran: string[] = [];
        const jobs = [job(ran, 'first', true), job(ran, 'second', false), job(ran, 'third', true)];

        // When - dev is beaten
        const [exit, refused] = await beaten(jobs, reachable);

        // Then - every job ran, and the beat failed in the first one's words
        expect([exit !== 0, refused.startsWith('engine.job-failed: first'), ran]).toStrictEqual([
            true,
            true,
            ['first', 'second', 'third'],
        ]);
    });

    test('a beat runs no job that does not apply to the machine, and names only the ones it ran', async () => {
        // Given - three jobs, the second not applying to dev
        const ran: string[] = [];
        const skipped: Job = {
            ...job(ran, 'second', false),
            applies: async () => await Promise.resolve(false),
        };

        // When - dev is beaten
        const calls = lifeCalls(
            { clock: { now: () => new Date(0) }, pid: 41 },
            {
                jobs: [job(ran, 'first', false), skipped, job(ran, 'third', false)],
                machines: reachable,
            },
        );
        const [exit, answered] = await new Program({ calls, name: 'spwn' }).told(background(), [
            'engine',
            'beat',
            'dev',
        ]);

        // Then - the first and the third ran, and the beat names them alone
        expect([exit, answered.trim(), ran]).toStrictEqual([
            0,
            '{"machine":"dev","jobs":["first","third"]}',
            ['first', 'third'],
        ]);
    });

    test('a beat of a machine that cannot be reached runs no job, refused extension.machine-unreachable', async () => {
        // Given - one job, over a machine that cannot be reached
        const ran: string[] = [];
        const unreached: Machines = {
            ...reachable,
            locate: async (_context, machine) => {
                await Promise.resolve();
                throw unreachable.of(machine);
            },
        };

        // When - dev is beaten
        const [, refused] = await beaten([job(ran, 'first', false)], unreached);

        // Then - refused before any job ran
        expect([refused, ran]).toStrictEqual(['extension.machine-unreachable: dev', []]);
    });
});
