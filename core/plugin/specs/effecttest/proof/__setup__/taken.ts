// value: what an effect answers for a value: the steps or blocks it gives, or the sentence it refuses with.
export function taken<T>(
    answer: (value: string) => readonly T[],
    value: string,
): Error | readonly T[] {
    try {
        return answer(value);
    } catch (error) {
        return error instanceof Error ? error : new Error(String(error));
    }
}
