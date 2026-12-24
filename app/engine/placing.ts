// value: the places of this Mac an end of a copy names: the place itself and each folder above it, each under one
// spelling; none for an end that a machine holds, told by its colon with no slash before it, as the copy reads it.
export function placesOf(end: string): { readonly above: readonly string[]; readonly at?: string } {
    if (end === '' || /^[^/:]+:/u.test(end)) {
        return { above: [] };
    }
    const parts = end.split('/').filter((part) => part !== '' && part !== '.');
    const named = parts.map((_, at) => `place:/${parts.slice(0, at + 1).join('/')}`);
    return { above: ['place:/', ...named.slice(0, -1)], at: named.at(-1) ?? 'place:/' };
}
