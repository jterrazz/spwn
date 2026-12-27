import { kept } from '../../../../kernel/secret/screen.ts';
import type { Need } from '../../../findings/contract/findings.ts';
import { newNeed } from '../../contract/notices.ts';
import type { Notice } from '../../contract/notices.ts';

// value: the most bytes of a need's words a notice carries.
const said = 240;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// value: whether a byte of UTF-8 continues a character, so a cut before it would split one.
function continued(byte: number): boolean {
    return byte >= 0x80 && byte < 0xc0;
}

// invariant: a need's words carry no control character, each told as a space, so no escape, return or bell of a
// machine's words reaches the owner's notification; they pass the screen of secrets and are cut to `said` bytes, on a
// whole character, before a notice carries them.
export function toldNeed(need: Need): Notice {
    let body = kept(`${need.machine}: ${need.says}`.replaceAll(/\p{Cc}/gu, ' '));
    const bytes = encoder.encode(body);
    if (bytes.length > said) {
        let cut = said;
        while (cut > 0 && continued(bytes[cut] ?? 0)) {
            cut -= 1;
        }
        body = `${decoder.decode(bytes.slice(0, cut))}…`;
    }
    return { body, kind: newNeed, machine: kept(need.machine), title: 'Spwn needs you' };
}
