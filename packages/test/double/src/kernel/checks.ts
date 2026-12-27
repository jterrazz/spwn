import { lowBits } from '../fs/modes.ts';
import { refuse } from '../fs/refusal.ts';

// invariant: the door's own checks, before the system is asked, as `packages/native/door/src/verbs.rs` makes them: a path is
// never empty nor holds a zero byte, a path below a folder never starts at the root, one name is one step, an entry is
// neither `.` nor `..`, and a mode holds the twelve bits alone.

export function path(written: string): string {
    return written === '' || written.includes('\0') ? refuse('EINVAL') : written;
}

export function below(written: string): string {
    return written.startsWith('/') ? refuse('EINVAL') : path(written);
}

export function step(written: string): string {
    return written.includes('/') ? refuse('EINVAL') : path(written);
}

export function entry(written: string): string {
    return written === '.' || written === '..' ? refuse('EINVAL') : step(written);
}

export function bits(mode: number): number {
    return Number.isInteger(mode) && mode >= 0 && mode <= 0o7777 ? lowBits(mode) : refuse('EINVAL');
}
