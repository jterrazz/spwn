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
import { judge } from './judge.ts';
import { showPreferences } from './preferences.ts';

// value: the engine's own calls of how it runs: its status, its configuration over a space, the owner's preferences,
// read by the names it is handed, and the judge of a face's build. A program handed no space declares no configuration:
// the sections of the Machine space and of the faces are the composition's that names them (PLAN-TS amendment 76),
// and it is never answered short of them.
export function own(
    started: Omit<Status, 'open'>,
    spaced: boolean,
    settled: Resolved,
    names: Names | undefined,
): readonly Handler[] {
    return [
        bind(statusOf, async () => await Promise.resolve({ open: true, ...started })),
        ...(spaced
            ? [bind(configurationOf, async () => await Promise.resolve(shown(settled)))]
            : []),
        bind(preferencesOf, showPreferences(`~/${preferences()}`, names)),
        bind(judgeOf, async (_context, input) => await Promise.resolve(judge(input))),
    ];
}
