import type { Job, Preview } from './gateway.ts';
import type { Part } from './plan.ts';

const MOST = 3;

function unshown({ says, plugin, version }: Part, job: Job): string | undefined {
    if (plugin === undefined) {
        return says;
    }
    const name = plugin.replace('@spwn/', '');
    const tool = job.tools.find((one) => one.name === plugin);
    if (!tool) {
        return name;
    }
    return tool.version !== undefined && version !== undefined && tool.version !== version
        ? `${name} ${version}`
        : undefined;
}

// value: what a plan holds that the sheet did not show, each named once; none when every step is for a tool it named.
export function surprises({ holds }: Preview, job: Job): string | undefined {
    const names = [...new Set((holds?.parts ?? []).flatMap((part) => unshown(part, job) ?? []))];
    if (names.length === 0) {
        return undefined;
    }
    const more = names.length - MOST;
    return names.slice(0, MOST).join(', ') + (more > 0 ? ` and ${String(more)} more` : '');
}
