// invariant: the one rule for a name several plugins of the Library declare, a setting or the way an app is installed
// by, whatever source holds each: the first of them by name holds it, never the first the Library happens to list, so
// the setting brick's shelf and the plugin brick's search for a way pick the same plugin (plan amendment 202). A plugin
// that could not be read is not among them; whether it refuses when none holds the name is each reader's.
export function holder<T>(
    read: ReadonlyMap<string, T>,
    holds: (one: T) => boolean,
): string | undefined {
    const [first] = [...read]
        .filter(([, one]) => holds(one))
        .map(([name]) => name)
        .toSorted();
    return first;
}
