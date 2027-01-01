import type { Follow } from '../../../application/fleet/read.ts';
import { reused } from '../../../application/fleet/same.ts';
import type { Wanted } from './fact.ts';
import { factsOf } from './facts.ts';
import { askedOnce, takenAt } from './fleet/asked.ts';
import type { Asked } from './fleet/asked.ts';
import { keeping, renewed } from './fleet/renewed.ts';
import { why } from './unread.ts';
import type { Link } from './watched.ts';

/** The reads the engine keeps and tells the change of: every one of the window whose contract says how fresh it is. */
export const FACTS: ReadonlySet<string> = new Set([
    'accounts.list',
    'activity.cause',
    'activity.show',
    'automations.list',
    'awake.show',
    'checks.list',
    'devices.list',
    'extensions.list',
    'hypervisor.show',
    'images.list',
    'journal.show',
    'library.list',
    'library.show',
    'machinefile.list',
    'machinefile.show',
    'machines.list',
    'needs.list',
    'permissions.list',
    'ports.list',
    'rules.list',
    'servers.list',
    'settings.levels',
    'storage.show',
    'upkeep.show',
]);

// value: how one read is asked and read: `at` is the instant its answer stands for. `after`, the acts that have a read
// value: the engine does not keep asked again.
export type Wants<T> = Omit<Asked<T>, 'read'> &
    Pick<Wanted, 'acted' | 'loose' | 'quiet'> & {
        readonly after?: ReadonlySet<string>;
        readonly read: (answer: unknown, at: number) => T | undefined;
    };

/** The one store of what the window reads: a read by its call and its input, whoever draws it. */
export type Store = { readonly follow: <T>(wants: Wants<T>) => Follow<T> };

const raw = (answer: unknown): unknown => answer;

// invariant: a read the engine keeps is watched; any other is asked as it always was. Both keep their last answer, so a
// invariant: page shown again draws it at once, dated, while it is read again.
export function storeOf(link: Link): Store {
    const follows = new Map<string, Follow<unknown>>();
    const watched = factsOf(link);
    function askedAs(wants: Wants<unknown>, input: Wanted['input']): Follow<unknown> {
        const { after, call, loose, what } = wants;
        const asking = askedOnce(link, { call, input, read: raw, what });
        const follow = loose === true ? asking : keeping(asking);
        return after === undefined ? follow : renewed(link, follow, after);
    }
    function followOf(wants: Wants<unknown>): Follow<unknown> {
        const { after: _, call, input = {}, read: _read, ...more } = wants;
        if (FACTS.has(call)) {
            return watched({ ...more, call, input });
        }
        const key = JSON.stringify([call, input]);
        const follow = follows.get(key) ?? askedAs(wants, input);
        follows.set(key, follow);
        return follow;
    }
    return {
        follow: (wants) => (heard, again) => {
            let was: unknown;
            return followOf(wants)((read) => {
                if (read.kind !== 'read') {
                    heard(read);
                    return;
                }
                const at = Math.min(read.at, takenAt(link, read.value));
                const value = wants.read(read.value, at);
                if (value === undefined) {
                    const said = why({ answer: read.value, kind: 'answer' }, wants.what);
                    heard({ kind: 'unread', said });
                    return;
                }
                const now = reused(was, value);
                was = now;
                heard({ ...read, at, value: now });
            }, again);
        },
    };
}
