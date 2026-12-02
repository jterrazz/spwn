const started = new Set<Promise<unknown>>();

// value: a task started for a peer's connection, held so that it is not lost; what it does not catch fails the run.
export const start = (task: Promise<unknown>): void => {
    started.add(task);
};
