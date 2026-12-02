import { outside } from '../../contract/errors.ts';

// invariant: a name is read by its words alone, before anything is opened: it is one or more names joined by slashes,
// none empty, `.` or `..`, and none holding a NUL; so no name reaches outside its folder by its letters.
export function clean(name: string): readonly [string, ...string[]] {
    if (name === '' || name.startsWith('/') || name.includes('\0')) {
        throw outside.of(name);
    }
    const [first = '', ...rest] = name.split('/');
    const parts: [string, ...string[]] = [first, ...rest];
    if (parts.some((part) => part === '' || part === '.' || part === '..')) {
        throw outside.of(name);
    }
    return parts;
}

// value: the mode a write leaves: the one the file had, or the one asked for a new file; the bits of permission alone,
// so a write never makes a file that runs as its owner or a group.
export function kept(had: number, there: boolean, asked: number): number {
    return (there ? had : asked) % 0o1000;
}
