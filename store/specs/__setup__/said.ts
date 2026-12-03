// value: the sentence an answer refuses with, or undefined when it refuses nothing.
export function refusal(answer: () => unknown): string | undefined {
    try {
        answer();
        return undefined;
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

// value: the last value a program was told for a key, in the `key=value` lines it reads back; empty when it was told none.
export function last(keys: readonly string[], name: string): string {
    return (
        keys
            .filter((key) => key.startsWith(`${name}=`))
            .at(-1)
            ?.slice(name.length + 1) ?? ''
    );
}
