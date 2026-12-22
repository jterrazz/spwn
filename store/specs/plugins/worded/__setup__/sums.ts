function sum(text: string): string {
    return new Bun.CryptoHasher('sha256').update(text).digest('hex');
}

// value: a document with its keys in one order and without the sentences a person reads: what it does to a machine.
function deed(value: unknown): unknown {
    if (Array.isArray(value)) {
        return value.map(deed);
    }
    if (typeof value !== 'object' || value === null) {
        return value;
    }
    return Object.entries(value)
        .filter(([key]) => key !== 'summary' && key !== 'fix')
        .toSorted(([one], [other]) => (one < other ? -1 : 1))
        .map(([key, held]) => [key, deed(held)]);
}

// value: where a script starts a text it hands on as it is, by the word that ends it.
const handed = /(?<!<)<<-?\s*(?<quote>['"]?)(?<end>[A-Za-z_]\w*)\k<quote>/u;

// value: the lines of a script that run: none that is blank or a comment, but the first when it names its shell, and
// each line of a text it hands on, which may be a script of its own.
function lines(text: string): readonly string[] {
    let end = '';
    return text.split('\n').filter((line, at) => {
        if (end !== '') {
            end = line.trim() === end ? '' : end;
            return true;
        }
        const read = line.trim();
        if (read === '' || (read.startsWith('#') && !(at === 0 && read.startsWith('#!')))) {
            return false;
        }
        end = handed.exec(line)?.groups?.end ?? '';
        return true;
    });
}

// value: whether a file of the store holds words that change nothing it does: a document, or a script of a shell.
export function isWorded(path: string): boolean {
    return /\.(?:sh|yaml|zsh)$/u.test(path);
}

// value: the sum of a file of the store, then the sum of what it does.
export function sumsOf(path: string, text: string): string {
    const does = path.endsWith('.yaml') ? deed(Bun.YAML.parse(text)) : lines(text);
    return `${sum(text)} ${sum(JSON.stringify(does))}`;
}

// value: whether a file is no longer the one whose sums were recorded, and does exactly what that one did.
export function onlyReworded(recorded: string, path: string, text: string): boolean {
    const [file, does] = recorded.split(' ');
    const [now, doesNow] = sumsOf(path, text).split(' ');
    return file !== now && does === doesNow;
}
