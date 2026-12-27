// value: where a browser a tool drives is found, as `probing` looks for it: by a command, a file of the home or a path of
// the system. The commands and the folders are those agent-browser 0.45.1 finds one by, read in a container on
// 2026-12-24, with the links of `~/.local/bin`, which a step's own shell may not look in. It also finds those Playwright
// and Puppeteer keep among the caches of the home, which no code names (K-05): the words say so.
export const browsers: readonly (readonly ['command' | 'home' | 'path', string])[] = [
    ['command', 'google-chrome'],
    ['command', 'google-chrome-stable'],
    ['command', 'chromium'],
    ['command', 'chromium-browser'],
    ['command', 'brave-browser'],
    ['command', 'brave-browser-stable'],
    ['home', '.local/bin/chromium'],
    ['home', '.agent-browser/browsers'],
    ['path', '/Applications/Google Chrome.app'],
    ['path', '/Applications/Chromium.app'],
    ['path', '/Applications/Brave Browser.app'],
];

// value: whether what the grouped probe printed says that no browser is there: one status a line, each of what is not
// there. An answer cut short, or a status of anything else, says nothing.
export function browserless(output: string): boolean {
    const said = output.split('\n').slice(0, -1);
    return said.length === browsers.length && said.every((one) => one === '1' || one === '127');
}

// value: what is said of a tool that drives a browser on a machine with none, and what adds one.
export function noBrowser(plugin: string, machine: string, add: string | undefined): string {
    const way =
        add === undefined ? 'install Google Chrome or Chromium there' : `run \`${add}\` to add one`;
    return `${plugin}: it drives a browser, and Spwn finds none on ${machine}: ${way}, unless Playwright or Puppeteer keeps one there`;
}
