import { shownAddress } from '../../../../kernel/secret/address.ts';
import { hold, known } from '../../../../kernel/secret/value.ts';
import type { Value } from '../../../../kernel/secret/value.ts';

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

const escapes = new Map([
    ['\\', String.raw`\\`],
    ['"', String.raw`\"`],
    ['\n', String.raw`\n`],
    ['\r', String.raw`\r`],
    ['\t', String.raw`\t`],
    ['\v', String.raw`\v`],
]);

// invariant: an address may hold a secret, so curl reads it on its standard input (`-K -`) and never among its words, as
// one quoted value of its configuration, so nothing in it is read as another option. One that hides nothing is
// shown whole in its plan, so its plan is the same once the engine started again.
export function addressed(address: string): Value {
    const quoted = address.replaceAll(/[\\"\n\r\t\v]/gu, (one) => escapes.get(one) ?? one);
    const said = new TextEncoder().encode(`url = "${quoted}"\n`);
    return shownAddress(address) === address ? known(said) : hold('', said);
}

// value: the address an input of curl holds, as a guest that does not exist reads it; none for any other input.
export function addressIn(input: Value): string {
    const said = new TextDecoder().decode(input.reveal());
    const quoted = /^url = "(?<quoted>.*)"\n$/su.exec(said)?.groups?.quoted ?? '';
    return quoted.replaceAll(
        /\\./gu,
        (pair) => [...escapes].find(([, written]) => written === pair)?.[0] ?? pair,
    );
}

// value: what a plan adds to an address it shows in part: nothing for one it shows whole.
export function restGiven(address: string): string {
    return shownAddress(address) === address ? '' : ', the rest of its address given privately';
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
