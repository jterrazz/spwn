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

// value: whether two names stand in one folder, by their words alone.
export function besides(one: string, other: string): boolean {
    const [ones, others] = [clean(one).slice(0, -1), clean(other).slice(0, -1)];
    return ones.length === others.length && others.every((part, at) => part === ones[at]);
}

// value: the mode a write leaves: the one the file had or the one asked, its bits of permission alone.
export function kept(had: number, there: boolean, asked: number): number {
    return (there ? had : asked) % 0o1000;
}
