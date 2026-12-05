import type { Need as Found } from '../../engine/findings/contract/findings.ts';
import { defineCall } from '../../extension/bind.ts';
import type { Extension } from '../../extension/extension.ts';
import { thisMac } from '../../extension/machine.ts';
import type { Page } from '../../extension/page.ts';
import { dashboard, gridIcon } from '../../extension/page.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import { brief, read } from './contract/overview.ts';
import type { Need } from './contract/overview.ts';
import { Overviews } from './internal/application/overview.ts';
import type { Needs, Reading, Titled } from './internal/application/overview.ts';
import { create, every, fix, overview, pair } from './internal/infrastructure/page/overview.ts';

// value: what the needs brick read of a machine, ranked, as it answers it.
export type Read = (context: Context, machine: string) => Promise<readonly Found[]>;

// value: what the overview answers of the needs when no needs brick is handed to it: one need that says they were not
// read, so the page never says that nothing needs the owner of what nobody read.
const notRead: Need = {
    id: '',
    check: 'needs',
    tone: 'warn',
    says: 'what this machine needs was not read: no brick reads it here',
    repair: 'read the overview again once the engine reads what a machine needs',
    fixes: false,
    unread: true,
};

// invariant: the core takes its own place on a machine the way an extension does: this page is a `Page` like any
// other, drawn from blocks, and the brick is handed what the needs brick read of a machine and every page that says
// a line, whether a machine is stopped, none saying none is, the size what runs a machine holds now, none saying
// none holds any, and the title a machine is shown by, none saying each is shown by its name. A need it is handed
// carries its call only as whether `needs fix` runs one: the overview runs nothing.
export function compose(
    needs: Read | undefined,
    briefs: readonly Page[],
    stopped?: (context: Context, machine: string) => Promise<boolean>,
    sized?: Reading,
    titled?: Titled,
): Extension {
    const shown: Needs =
        needs === undefined
            ? async () => await Promise.resolve([notRead])
            : async (context, machine) => {
                  const found = await needs(context, machine);
                  return found.map((need) => ({
                      id: need.id,
                      check: need.check,
                      tone: need.tone,
                      says: need.says,
                      repair: need.repair,
                      fixes: need.fix !== undefined && need.from === thisMac,
                      unread: need.unread,
                  }));
              };
    const overviews = new Overviews(shown, briefs, stopped, sized, titled);
    return {
        name: 'overview',
        summary: 'One read of everything a machine needs from its owner.',
        calls: [
            defineCall({
                declaration: read,
                run: async (context, machine) => await overviews.read(context, machine),
            }),
            defineCall({
                declaration: brief,
                run: async (context, machine) => await overviews.brief(context, machine),
            }),
        ],
        pages: [
            {
                id: 'overview',
                title: 'Overview',
                icon: gridIcon,
                order: 1,
                pattern: dashboard,
                answers: read.name,
                acts: [fix, create, pair],
                blocks: overview,
                every,
            },
        ],
    };
}
