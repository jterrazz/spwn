import type { Follow } from '../../../application/fleet/read.ts';
import { factsOf } from './facts.ts';
import { askedOnce, takenAt } from './fleet/asked.ts';
import type { Asked } from './fleet/asked.ts';
import { keeping, renewed } from './fleet/renewed.ts';
import { why } from './unread.ts';
import type { Link } from './watched.ts';

// value: the reads the engine keeps and tells the change of. A call added here is followed, with nothing else to change.
const FACTS: ReadonlySet<string> = new Set(['machines.list', 'needs.list', 'ports.list']);

type After = 'every' | ReadonlySet<string>;
export type Wants<T> = Asked<T> & {
    // value: the acts whose answer has it read again: every act, those named, or none.
    readonly after?: After;
    // value: a private read, which nothing holds once no page shows it.
    readonly loose?: true;
};

/** The one store of what the window reads: a read by its call and its input, whoever draws it. */
export type Store = { readonly follow: <T>(wants: Wants<T>) => Follow<T> };

const raw = (answer: unknown): unknown => answer;

function keyOf({ call, input = {}, every }: Asked<unknown>): string {
    return JSON.stringify([call, input, every]);
}

// invariant: a read the engine keeps is watched; any other is asked as it always was. Both keep their last answer, so a
// invariant: page shown again draws it at once, dated, while it is read again.
export function storeOf(link: Link): Store {
    const follows = new Map<string, Follow<unknown>>();
    const watched = factsOf(link);
    function askedAs(wants: Wants<unknown>): Follow<unknown> {
        const { after, loose, ...asked } = wants;
        const asking = askedOnce(link, { ...asked, read: raw });
        const follow = loose === true ? asking : keeping(asking);
        return after === undefined
            ? follow
            : renewed(link, follow, after === 'every' ? undefined : after);
    }
    function followOf(wants: Wants<unknown>): Follow<unknown> {
        const { after = new Set<string>(), call, input = {}, what } = wants;
        if (FACTS.has(call)) {
            return watched({ after, call, input, what });
        }
        const key = keyOf(wants);
        const follow = follows.get(key) ?? askedAs(wants);
        follows.set(key, follow);
        return follow;
    }
    return {
        follow: (wants) => (heard) =>
            followOf(wants)((read) => {
                if (read.kind !== 'read') {
                    heard(read);
                    return;
                }
                const value = wants.read(read.value);
                heard(
                    value === undefined
                        ? {
                              kind: 'unread',
                              said: why({ answer: read.value, kind: 'answer' }, wants.what),
                          }
                        : { ...read, at: Math.min(read.at, takenAt(link, read.value)), value },
                );
            }),
    };
}
