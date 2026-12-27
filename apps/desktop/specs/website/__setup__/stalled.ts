import type {
    Heard,
    Timer,
    Transport,
} from '../../../src/infrastructure/outbound/engine/watched.ts';

type Tell = (heard: Heard) => void;
type Input = Readonly<Record<string, unknown>>;

const ACTIVITY = 'activity.show';
const MINUTE = 60_000;
const GB = 1024 ** 3;
const FAILED = { failure: { code: 'unread', when: 'the machine was measured' } };

// value: two needs an engine reads with no act of its own, each repaired by words and commands.
const NEEDS = {
    needs: [
        {
            check: 'job',
            from: 'This Mac',
            id: 'job-browser',
            machine: 'dev',
            repair: 'Apply the job again. If the browser stays broken, on the Mac run `spwn-next plugins remove @spwn/browser-sandbox --on dev --confirm "@spwn/browser-sandbox"`, then apply the job again.',
            says: 'The browser of dev does not open',
            tone: 'warn',
        },
        {
            check: 'job',
            from: 'This Mac',
            id: 'job-claude',
            machine: 'dev',
            repair: 'In the machine run `claude auth login`. If Claude does not start, in the machine run `mkdir -p ~/set-aside && mv ~/.claude ~/set-aside/claude-of-the-first-try`, then sign in again.',
            says: 'Claude is signed out on dev',
            tone: 'warn',
        },
    ],
};

const lineOf = (said: unknown): Heard => ({ kind: 'line', line: JSON.stringify(said) });

const nothing = (): void => undefined;

const parsed = (text: string): unknown => JSON.parse(text);

const isObject = (value: unknown): value is Input =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

// value: one minute of a Mac whose disk was measured, or was not on the second reading alone.
function gapped(reading: number): unknown {
    const at = new Date().toISOString();
    const disk = { total: 100 * GB, used: 60 * GB };
    const sample = { at, busy: 20, disk, memory: { total: 16 * GB, used: 4 * GB } };
    const latest = reading === 2 ? { at, unread: 'not running' } : sample;
    return { answer: { disk, samples: [sample, latest] } };
}

// value: the inputs of the activities a watch names, each by the key it is told under.
function activitiesOf(input: Input): ReadonlyMap<string, Input> {
    const want = Array.isArray(input.want) ? input.want.map(String) : [];
    return new Map(
        want.flatMap((key) => {
            const one = parsed(key);
            return isObject(one) && one.call === ACTIVITY && isObject(one.input)
                ? [[key, one.input]]
                : [];
        }),
    );
}

// value: what one call answers at once, without its envelope.
function answerOf(transport: Transport, input: Input): Input {
    let said: Input = {};
    transport(ACTIVITY, input, (heard) => {
        const one = heard.kind === 'line' ? parsed(heard.line) : undefined;
        said = isObject(one) ? one : said;
    });
    return said;
}

// invariant: an engine that is watched reads each activity again every minute and tells it. Under `activity.refresh` the
// invariant: first of those readings fails, and the next one is good.
function minutely(transport: Transport, timer: Timer, isFailing: boolean): Transport {
    let rev = 0;
    return (call, input, tell, word) => {
        if (call !== 'facts.watch') {
            return transport(call, input, tell, word);
        }
        const wanted = activitiesOf(input);
        const keys = Array.isArray(input.want) ? input.want.map(String) : [];
        const say = (facts: readonly unknown[], more = {}): void => {
            tell(lineOf({ each: { epoch: 'e1', facts, gone: [], whole: false, ...more } }));
        };
        let stop = nothing;
        const next = (): void => {
            stop = timer.after(MINUTE, () => {
                rev += 1;
                const at = Date.now();
                say(
                    [...wanted].map(([key, one]) => ({
                        ...(isFailing && rev === 1 ? FAILED : answerOf(transport, one)),
                        at,
                        key,
                        rev,
                        stale: false,
                    })),
                );
                next();
            });
        };
        say([], { keys });
        next();
        return () => {
            stop();
        };
    };
}

// invariant: recovery requires the reader to hang up the silent call.
function silent(transport: Transport, stall: string): Transport {
    const target = stall === 'status.refresh' ? 'engine.status' : stall;
    let skip = stall === 'status.refresh';
    let ready = false;
    return (call, input, tell: Tell, word) => {
        const span = globalThis.location.hash === '#/machines' ? '1h' : '6m';
        if (ready || call !== target || (call === ACTIVITY && input.span !== span)) {
            return transport(call, input, tell, word);
        }
        if (skip) {
            skip = false;
            return transport(call, input, tell, word);
        }
        document.documentElement.dataset.stalled = call;
        return () => {
            ready = true;
        };
    };
}

function gapping(transport: Transport): Transport {
    let readings = 0;
    return (call, input, tell, word) => {
        if (call !== ACTIVITY || input.span !== '1h') {
            return transport(call, input, tell, word);
        }
        readings += 1;
        tell(lineOf(gapped(readings)));
        return () => undefined;
    };
}

/** The engine of a story whose `stall` is what does not come: below the shell and the page's one store of reads. */
export function stalledBy(stall: null | string, timer: Timer) {
    return (transport: Transport): Transport => {
        if (stall === null) {
            return transport;
        }
        if (stall === 'needs.words') {
            return (call, input, tell, word) => {
                if (call !== 'needs.list') {
                    return transport(call, input, tell, word);
                }
                tell(lineOf({ answer: NEEDS }));
                return nothing;
            };
        }
        if (stall === 'disk.gap') {
            return minutely(gapping(transport), timer, false);
        }
        return stall === 'activity.refresh'
            ? minutely(transport, timer, true)
            : silent(transport, stall);
    };
}
