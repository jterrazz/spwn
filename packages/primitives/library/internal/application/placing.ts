// value: the line of a text a fault is about: that of the key, or of the name, it says; none when it
// says none of this text.
function lineOf(text: string, says: string): number | undefined {
    const word = /`(?<word>[^`]+)`/u.exec(says)?.groups?.word;
    const key = /^(?<key>[a-z]+): /u.exec(says)?.groups?.key ?? word?.split(':')[0];
    const lines = text.split('\n');
    const at = key === undefined ? -1 : lines.findIndex((line) => line.startsWith(`${key}:`));
    const line =
        at === -1 ? lines.findIndex((one) => word !== undefined && one.includes(word)) : at;
    return line === -1 ? undefined : line + 1;
}

// value: a fault with the line it is about: the one the reader of YAML counted, else the one it is found at.
export function placed(text: string, says: string): string {
    const plainly = says.replace(/^it is no YAML: /u, '').split('\n', 1)[0] ?? '';
    const counted = /^(?<line>\d+):\d+: /u.exec(plainly)?.groups?.line;
    const line = counted ?? (plainly.startsWith('it has no ') ? undefined : lineOf(text, plainly));
    const told = plainly.replace(/^\d+:\d+: /u, '');
    return line === undefined ? told : `line ${String(line)}: ${told}`;
}
