// value: whether a status told as data says an engine is open.
export function openIn(stdout: string): boolean {
    const read: unknown = JSON.parse(stdout);
    const data: unknown =
        typeof read === 'object' && read !== null ? Reflect.get(read, 'data') : undefined;
    return typeof data === 'object' && data !== null && Reflect.get(data, 'open') === true;
}
