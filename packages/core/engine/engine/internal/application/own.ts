import { bind } from '../../../../kernel/call/call.ts';
import type { Handler } from '../../../../kernel/call/call.ts';
import { preferences } from '../../../../kernel/configuration/place.ts';
import { configurationOf } from '../../contract/configuration.ts';
import { judgeOf } from '../../contract/judge.ts';
import { preferencesOf } from '../../contract/preferences.ts';
import { statusOf } from '../../contract/status.ts';
import type { Status } from '../../contract/status.ts';
import { shown } from './configuration.ts';
import type { Resolved } from './configuration.ts';
import type { Names } from './gateway/preferences.ts';
import type { Process } from './gateway/process.ts';
import { judge } from './judge.ts';
import { showPreferences } from './preferences.ts';
import { outdatedIn } from './renewing.ts';

// value: the status, which says when the program that runs was replaced since, and by what the new one opens.
async function status(
    started: Omit<Status, 'open'>,
    running: Process | undefined,
): Promise<Status> {
    const [old] = running === undefined ? [] : await outdatedIn(running);
    return {
        open: true,
        ...started,
        ...(old === undefined ? {} : { outdated: `${old.says}; ${old.repair}` }),
    };
}

// value: the engine's own calls of how it runs: its status, its configuration over the machinery, the owner's preferences,
// read by the names it is handed, and the judge of a face's build. A program handed no machinery declares no configuration:
// the sections of the machinery and of the faces are the composition's that names them, and it is never answered
// short of them.
export function own(
    started: Omit<Status, 'open'>,
    machined: boolean,
    settled: Resolved,
    {
        names,
        running,
    }: { readonly names: Names | undefined; readonly running: Process | undefined },
): readonly Handler[] {
    return [
        bind(statusOf, async () => await status(started, running)),
        ...(machined
            ? [bind(configurationOf, async () => await Promise.resolve(shown(settled)))]
            : []),
        bind(preferencesOf, showPreferences(`~/${preferences()}`, names)),
        bind(judgeOf, async (_context, input) => await Promise.resolve(judge(input))),
    ];
}
