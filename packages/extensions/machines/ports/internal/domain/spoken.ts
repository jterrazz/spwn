// value: the most letters of a line another program wrote that a refusal repeats.
const most = 200;

// value: a control sequence of a terminal and a control string, by the control letter each opens with.
const sequence = /(?:(?![\t\n\r])\p{Cc}\[|\u009B)[0-?]*[ -/]*[@-~]/gu;
const text = /(?![\t\n\r])\p{Cc}\][^\p{Cc}]*(?:\p{Cc}\\?)?/gu;

// value: a page of Tailscale, where a refusal it can lift is lifted.
const repair = /https:\/\/(?:[a-z0-9-]+\.)*tailscale\.com\/[^\s\p{Cc}]{1,300}(?!\S)/u;

function plain(words: string): string {
    return words
        .replaceAll(sequence, '')
        .replaceAll(text, '')
        .replaceAll(/[^\P{Cc}\t\n\r]|\p{Cf}/gu, '');
}

// invariant: a line too long is cut between two words, never inside one: the half of a secret reads as no secret, so
// nothing would withhold it.
function bounded(line: string): string {
    if (line.length <= most) {
        return line;
    }
    const at = line.slice(0, most + 1).lastIndexOf(' ');
    return at > 0 ? `${line.slice(0, at)}…` : '…';
}

// value: what a program said, as a refusal repeats it: its first line without what moves a terminal, cut at the most,
// then the page of Tailscale a later line names; empty when it said nothing.
export function spoken(words: string): string {
    const [line = '', ...later] = plain(words)
        .split(/[\n\r]+/u)
        .map((one) => one.trim())
        .filter((one) => one !== '');
    const said = bounded(line);
    const page = later.map((one) => repair.exec(one)?.[0]).find((one) => one !== undefined);
    return page === undefined || said.includes(page) ? said : `${said} ${page}`;
}
