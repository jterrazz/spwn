// value: whether one letter is a control letter: C0 with NUL, DEL, C1, or a line or paragraph separator.
function control(code: number): boolean {
    return code < 0x20 || (code >= 0x7f && code <= 0x9f) || code === 0x20_28 || code === 0x20_29;
}

export function controlled(text: string): boolean {
    for (let at = 0; at < text.length; at += 1) {
        if (control(text.codePointAt(at) ?? 0)) {
            return true;
        }
    }
    return false;
}

// value: a text as a sentence quotes it, every control letter JSON leaves as it is written as its escape.
export function quoted(text: string): string {
    const json = JSON.stringify(text);
    let said = '';
    for (let at = 0; at < json.length; at += 1) {
        const code = json.codePointAt(at) ?? 0;
        said += control(code) ? `\\u${code.toString(16).padStart(4, '0')}` : json.charAt(at);
    }
    return said;
}

export function climbs(part: string): boolean {
    return part === '' || part === '.' || part === '..';
}

const https = 'https://';

// invariant: a script is fetched over https alone, from an address with no space, no control letter and no user or
// password before its host.
export function fetchedSafely(url: string): boolean {
    const authority = url.slice(https.length).split(/[/?#]/u)[0] ?? '';
    return (
        url.startsWith(https) &&
        authority !== '' &&
        !authority.includes('@') &&
        !/\s/u.test(url) &&
        !controlled(url)
    );
}
