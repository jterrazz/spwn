// value: what is done once those milliseconds passed, and how to call it off.
export type After = (ms: number, done: () => void) => () => void;

// value: the same on the timers of the process.
export function after(ms: number, done: () => void): () => void {
    const timer = setTimeout(done, ms);
    return () => {
        clearTimeout(timer);
    };
}
