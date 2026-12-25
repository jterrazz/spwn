// value: one name of a path, as a disk that tells apart neither capitals nor the forms of an accent reads it.
function folded(name: string): string {
    return name.normalize('NFD').toUpperCase().toLowerCase().normalize('NFD');
}

// value: the names of an absolute path, each `..` climbed by its words alone, as the copy climbs it.
function namesOf(path: string): readonly string[] {
    const names: string[] = [];
    for (const name of path.split('/')) {
        if (name === '..') {
            names.pop();
        } else if (name !== '' && name !== '.') {
            names.push(folded(name));
        }
    }
    return names;
}

// value: the places of this Mac an end of a copy names: the place itself and each folder above it, each under one
// spelling; none for an end that a machine holds, told by its colon with no slash before it, as the copy reads it.
// invariant: a path that is not absolute is read from a folder its line does not say, so it is keyed as the disk whole.
// One through a link needs no key: the copy refuses it.
export function placesOf(end: string): { readonly above: readonly string[]; readonly at?: string } {
    if (end === '' || /^[^/:]+:/u.test(end)) {
        return { above: [] };
    }
    const names = end.startsWith('/') ? namesOf(end) : [];
    const above = names.map((_, at) => `/${names.slice(0, at).join('/')}`);
    return { above, at: `/${names.join('/')}` };
}
