import { guest, guestMarker } from '@spwn/test/bin';
import { settled as released } from '@spwn/test/double';

// value: the folder the run stood in when the first suite of the guest was loaded.
const came = process.cwd();

// invariant: a test of the guest that moved the process into a folder of its own leaves it where the run stood, so no
// later suite runs, nor is reported, from a folder a test made and took away.
export function settled(): void {
    process.chdir(came);
    released();
}

// value: the way a proof of the real kernel is declared: it runs where the host says it is a marked throwaway guest,
// since the real kernel's folders, sockets and processes are the host's, and nowhere else.
export const onGuest = guest(guestMarker) ? describe : describe.skip;
