import { shownAddress } from '../../../../kernel/secret/address.ts';

// value: what a fetch may take: its seconds from the first to the last byte, and its bytes.
export type Bound = { readonly bytes: number; readonly seconds: number };

// value: the words of curl that hold a fetch to its bound. A server that never answers is given up after 20 seconds.
export function within({ bytes, seconds }: Bound): readonly string[] {
    return [
        '--connect-timeout',
        '20',
        '--max-time',
        String(seconds),
        '--max-filesize',
        String(bytes),
    ];
}

const none = 'gave no answer';
const partial = 'stopped before its whole answer came';

// invariant: a fetch that failed on its way names the address it asked, as an address is shown, and which limit it met;
// an answer the server gave whole, such as an address it does not hold, is not one of these.
export function unheard(address: string, exit: number, bound: Bound): string | undefined {
    const why = new Map([
        [6, none],
        [7, none],
        [18, partial],
        [28, `did not answer whole within ${String(bound.seconds)} seconds`],
        [56, partial],
        [63, `serves more than the ${String(bound.bytes)} bytes Spwn takes`],
    ]).get(exit);
    return why === undefined ? undefined : `${shownAddress(address)} ${why}`;
}
