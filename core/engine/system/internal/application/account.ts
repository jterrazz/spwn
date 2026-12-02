import type { Door } from '../../contract/kernel.ts';
import { cleaned } from './resolved.ts';

// invariant: the home of the account is the one the system's list of users holds for the process's own user, whole
// and written clean; a list that cannot be read, or a home that is not whole, is none.
export async function account(door: Door): Promise<string> {
    const told = await door.getpwuid();
    if ('errno' in told) {
        return '';
    }
    const { home } = told.value;
    return home.startsWith('/') && cleaned(home) === home ? home : '';
}
