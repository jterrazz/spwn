import type { Files } from '../../../__setup__/files.ts';

// value: one job of a workflow: the system its runner is, whether it marks its runner as a throwaway guest, the targets of the Makefile it makes, and every command it
// runs.
export type Job = {
    readonly mac: boolean;
    readonly marked: boolean;
    readonly name: string;
    readonly runs: readonly string[];
    readonly targets: readonly string[];
};

const folder = '.github/workflows';

// value: the commands of a job: what follows each `run:`, on its line or in the block below it.
function runsOf(job: string): readonly string[] {
    return [
        ...job.matchAll(
            /^(?<indent> *)(?:- )?run: (?<line>.*)(?<block>(?:\n\k<indent> {4,}.*)*)/gmu,
        ),
    ]
        .map((found) => `${found.groups?.line ?? ''}${found.groups?.block ?? ''}`)
        .flatMap((text) => text.split('\n'))
        .map((line) => line.trim())
        .filter((line) => line !== '' && line !== '|');
}

// value: the targets a command makes, a `NAME=value` and an option left out.
function targetsOf(command: string): readonly string[] {
    const [, words = ''] = /^make (?<words>[^&|;]*)/u.exec(command) ?? [];
    return words.split(' ').filter((word) => /^[a-z][a-z-]*$/u.test(word));
}

// invariant: a workflow counts when a pull request or a push to `main` starts it: one started by a tag or by hand
// tells of a red test after it was merged. A job the day alone starts counts no more than they do.
function counts(workflow: string): boolean {
    const [started = ''] = workflow.split('\njobs:\n');
    return /^ {4}(?:pull_request|push):\n {8}branches: \[main\]$/mu.test(started);
}

function jobsOf(workflow: string): readonly Job[] {
    const [, jobs = ''] = workflow.split('\njobs:\n');
    return jobs
        .split(/^(?= {4}[a-z-]+:$)/mu)
        .filter(
            (job) =>
                job.trim() !== '' && !job.includes("        if: github.event_name == 'schedule'\n"),
        )
        .map((job) => {
            const runs = runsOf(job);
            return {
                mac: /^ +runs-on: macos-/mu.test(job),
                marked: runs.some((line) => line.endsWith('tee /var/tmp/spwn-proof-guest')),
                name: /^ {4}(?<name>[a-z-]+):$/mu.exec(job)?.groups?.name ?? '',
                runs,
                targets: runs.flatMap(targetsOf),
            };
        });
}

// value: every job a pull request or a push to `main` may start.
export function jobsIn(files: Files): readonly Job[] {
    return files
        .list(folder)
        .filter((entry) => entry.name.endsWith('.yaml'))
        .map((entry) => files.read(`${folder}/${entry.name}`) ?? '')
        .filter(counts)
        .flatMap(jobsOf);
}
