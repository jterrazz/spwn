import { defineModel } from '../../define.ts';
import { compare, said, unproven, without } from '../../program.ts';
import type { Answer, Respond } from '../../program.ts';
import { session } from '../../slices.ts';

const list: Respond = (state) => {
    const jobs = Object.entries(state.jobs)
        .toSorted(([a], [b]) => compare(a, b))
        .map(([label, job]) => `${job.pid > 0 ? String(job.pid) : '-'}\t${job.exit}\t${label}\n`);
    return [said({ stdout: `PID\tStatus\tLabel\n${jobs.join('')}` }), state];
};

function failed(exit: number, why: string): Answer {
    return said({ exit, stderr: `Boot-out failed: ${exit}: ${why}\n` });
}

const target = /^(?<domain>gui|user)\/(?<uid>\d+)\/(?<label>[^/]+)$/u;

// invariant: a domain of another user is no one's to boot a job out of (1, Operation not permitted); the user's own
// `user` domain holds the jobs and says 3 of one it does not; its `gui` domain exists only for a user logged in at the
// machine, and a session that came in over ssh has none (125). A job the domain holds is taken out, in the `gui` one.

const bootout: Respond = (state, words) => {
    const named = target.exec(words.target ?? '')?.groups;
    const label = named?.label ?? '';
    if (named === undefined) {
        return [unproven, state];
    }
    if (Number(named.uid) !== state.uid) {
        return [failed(1, 'Operation not permitted'), state];
    }
    if (named.domain === 'user') {
        return [label in state.jobs ? unproven : failed(3, 'No such process'), state];
    }
    if (!state.read(session).gui) {
        return [failed(125, 'Domain does not support specified action'), state];
    }
    if (!(label in state.jobs)) {
        return [failed(3, 'No such process'), state];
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
        "`launchctl`, on the Mac alone, for its user's jobs: `list`, and `bootout` of `gui/<number>/<label>` or `user/<number>/<label>`: a domain of another user is refused (1), a `gui` domain the session has none of, as one that came in over ssh, is refused (125), and a job its domain does not hold is no process (3). It reads the jobs it holds.",
    observe: (state) => Object.keys(state.jobs).toSorted(compare),
    program: 'launchctl',
});
