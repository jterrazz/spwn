import { named, recordedAt, refused, released } from './released.ts';

// invariant: the commit to release is held to the sums its own tree holds, never to those of the files here.
function held(commit: string): void {
    const tagged = released(commit);
    const sums = recordedAt(tagged.commit);
    const why = refused(sums, released(sums.commit), tagged);
    if (why.length === 0) {
        process.stdout.write(`${tagged.commit} holds the store recorded of ${sums.commit}\n`);
        return;
    }
    const renew = 'Run `pnpm --filter @spwn/store record <commit>`, commit the sums, and tag that.';
    process.stderr.write(`${[...why, renew].join('\n')}\n`);
    process.exitCode = 1;
}

const commit = named('recorded');
if (commit !== undefined) {
    held(commit);
}
