// value: the most one step of a story takes, in milliseconds: a whole story of these takes less on a hosted
// value: machine.
const STEP = 28_000;

// value: when a story stops waiting, in milliseconds since its first step: before the runner stops it with no word.
const STORY = 28_000;

// invariant: a step that hangs is red by its name, with the time of each one before it, while the runner still hears
// invariant: it. Nothing is asked twice, and a step that fails keeps its own error.
/** The steps of one story, each waited for a bounded time and named when it does not end. */
export function stepped({
    step = STEP,
    story = STORY,
}: {
    readonly step?: number;
    readonly story?: number;
} = {}): <Out>(name: string, act: () => Promise<Out>) => Promise<Out> {
    const began = performance.now();
    const ended: string[] = [];
    return async (name, act) => {
        const from = performance.now();
        const left = Math.max(0, Math.min(step, story - (from - began)));
        let timer: ReturnType<typeof setTimeout> | undefined;
        const late = new Promise<never>((_resolve, reject) => {
            timer = setTimeout(() => {
                const before = ended.length === 0 ? 'nothing' : ended.join(', ');
                reject(
                    new Error(`"${name}" did not end in ${left.toFixed(0)} ms, after ${before}`),
                );
            }, left);
        });
        try {
            const out = await Promise.race([act(), late]);
            ended.push(`${name} ${(performance.now() - from).toFixed(0)} ms`);
            return out;
        } finally {
            clearTimeout(timer);
        }
    };
}
