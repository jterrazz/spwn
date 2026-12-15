// value: what a listing says the last night left on the first file it lists, none when it says nothing.
export function leftOf(listed: string): unknown {
    const read: unknown = JSON.parse(listed);
    const files: unknown =
        typeof read === 'object' && read !== null ? Reflect.get(read, 'files') : [];
    const first: unknown = Array.isArray(files) ? files[0] : undefined;
    return typeof first === 'object' && first !== null ? Reflect.get(first, 'left') : undefined;
}
