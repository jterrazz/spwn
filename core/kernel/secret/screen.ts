import { bare, credentials, header, issuedSpans, privateKey, query, replaced, run } from './shapes.ts';
import { marker } from './value.ts';

function bareRuns(text: string): string {
    const spans = [...text.matchAll(run)]
        .map((found) => [found.index, found.index + found[0].length] as const)
        .filter((at) => bare(text, at));
    return replaced(text, spans);
}

// invariant: each secret in outside words reads the marker, word by word; every other word is kept as given, and
// withheld says one was replaced. A text a tool or a cause wrote is screened before it crosses a contract.
export function screen(text: string): readonly [kept: string, withheld: boolean] {
    let kept = text.replaceAll(privateKey, () => marker);
    kept = kept.replaceAll(header, (_whole, named: string) => named + marker);
    kept = credentials(kept);
    kept = kept.replaceAll(query, (_whole, named: string) => named + marker);
    kept = replaced(kept, issuedSpans(kept));
    kept = bareRuns(kept);
    return [kept, kept !== text];
}

export function kept(text: string): string {
    return screen(text)[0];
}

// value: whether text holds a shape that names its issuer: the set no fixture, frame or page may ever carry, since
// none collides with data.
export function issued(text: string): boolean {
    return issuedSpans(text).length > 0;
}
