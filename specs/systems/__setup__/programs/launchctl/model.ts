import { compare, said, unproven } from '../../program.ts';
import type { Model, Respond } from '../../program.ts';

const list: Respond = (state) => {
    const jobs = Object.keys(state.jobs)
        .toSorted(compare)
        .map((label) => {
            const job = state.jobs[label];
            const process = job !== undefined && job.pid > 0 ? String(job.pid) : '-';
            return `${process}\t${job?.exit ?? 0}\t${label}\n`;
        });
    return [said({ stdout: `PID\tStatus\tLabel\n${jobs.join('')}` }), state];
};

const bootout: Respond = (state, words) => {
    const domain = `gui/${state.uid}/`;
    const target = words.target ?? '';
    const label = target.slice(domain.length);
    if (!target.startsWith(domain) || label === '' || label.includes('/')) {
        return [unproven, state];
    }
    if (!(label in state.jobs)) {
        return [said({ exit: 3, stderr: 'Boot-out failed: 3: No such process\n' }), state];
    }
    const next = state.clone();
    delete next.jobs[label];
    return [said({}), next];
};

// value: `launchctl`, on the Mac alone, for the jobs it holds for the machine's user: `list`, a line of titles then one
// line a job, sorted by label, its process or a dash and the status its last run exited with; and `bootout` of a job of
// the user's own domain, `gui/<number>/<label>`, which takes the job out, and of one it does not hold, the failure it
// says. A domain of another user is unproven. What it reads of a machine is the jobs it holds.
export function model(): Model {
    return {
        claims: [
            { answer: list, shape: 'list' },
            { answer: bootout, shape: 'bootout <target>' },
        ],
        observe: (state) => Object.keys(state.jobs).toSorted(compare),
        program: 'launchctl',
    };
}
