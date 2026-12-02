import { guest, guestMarker } from '@spwn/emulate/shim';

export { settled } from '@spwn/emulate';

// value: the way a proof of the real kernel is declared: it runs where the host says it is a marked throwaway guest,
// since the real kernel's folders, sockets and processes are the host's, and nowhere else.
export const onGuest = guest(guestMarker) ? describe : describe.skip;
