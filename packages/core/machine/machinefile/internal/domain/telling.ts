import type { Step } from '../../contract/documents.ts';

// value: the command of a step in a sentence: whole when it is one line, else by how many lines it has, since a script
// in a refusal hides what every step does. The digest covers it whole either way.
function brief(run: string): string {
    const lines = run.trimEnd().split('\n').length;
    return lines === 1 ? run : `a script of ${String(lines)} lines`;
}

// invariant: a plan is told in one line, each step in its order by its key, its words and its command (`brief`), an
// admin step and a step that takes back marked so; a plan with no step says it does nothing.
export function told(steps: readonly Step[]): string {
    if (steps.length === 0) {
        return 'nothing to do';
    }
    return steps
        .map((step) => {
            const run = `${step.root === true ? 'as root: ' : ''}${brief(step.run)}`;
            const key = step.removes === true ? `${step.key}, taken back` : step.key;
            return `${key}: ${step.does} (${run})`;
        })
        .join('; ');
}
