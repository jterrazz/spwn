import { defineModel } from '../../define.ts';
import { compare, said, unproven, without } from '../../program.ts';
import type { Respond } from '../../program.ts';

const list: Respond = (state) => {
    const jobs = Object.entries(state.jobs)
        .toSorted(([a], [b]) => compare(a, b))
        .map(([label, job]) => `${job.pid > 0 ? String(job.pid) : '-'}\t${job.exit}\t${label}\n`);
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
    next.jobs = without(next.jobs, label);
    return [said({}), next];
};

export const program = defineModel({
    claims: [
        { respond: list, shape: 'list' },
        { respond: bootout, shape: 'bootout <target>' },
    ],
    description:
        "`launchctl`, on the Mac alone, for its user's jobs: `list`, and `bootout gui/<number>/<label>`; a domain of another user is unproven. It reads the jobs it holds.",
    observe: (state) => Object.keys(state.jobs).toSorted(compare),
    program: 'launchctl',
});
