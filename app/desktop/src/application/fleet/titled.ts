// value: the checks the store ships without a title of their own, by the words a person knows them by. A plugin's file
// value: names its check for a program, and every byte of it is held by each machine that has it.
export const TITLES: ReadonlyMap<string, string> = new Map([
    ['browser-ready', 'Browser check'],
    ['claude-auth', 'Claude sign-in'],
    ['compiler-ready', 'Compiler check'],
    ['docker-daemon', 'Docker check'],
    ['duckdb-answers', 'DuckDB check'],
    ['encoder-ready', 'Video encoder check'],
    ['fonts-ready', 'Fonts check'],
    ['github-auth', 'GitHub sign-in'],
    ['hyperframes-doctor', 'HyperFrames check'],
    ['hyperframes-telemetry', 'HyperFrames privacy check'],
    ['jupyter-kernel', 'Notebook check'],
    ['ocr-ready', 'Receipt reader check'],
    ['spreadsheet-ready', 'Spreadsheet check'],
]);
