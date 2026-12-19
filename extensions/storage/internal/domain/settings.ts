// value: where a file of settings in the npm way says a tool keeps a folder: set is false when no line names the key;
// otherwise below is the clean path below the home of a value that opens with `~/`, and whole the clean path of a
// value that is whole, each the last line's. A value of neither form, relative or naming a variable, is neither.
export type Place = {
    readonly set: boolean;
    readonly below: string;
    readonly whole: string;
};

// invariant: a path is made clean as Go's `path.Clean` makes it: no empty or `.` step, a `..` taking back the step
// before it, never past the root of a whole path, and `.` for a relative path that names nothing.
function clean(at: string): string {
    const rooted = at.startsWith('/');
    const steps: string[] = [];
    for (const step of at.split('/')) {
        if (step === '' || step === '.') {
            continue;
        }
        if (step !== '..') {
            steps.push(step);
        } else if (steps.length > 0 && steps.at(-1) !== '..') {
            steps.pop();
        } else if (!rooted) {
            steps.push(step);
        }
    }
    const joined = steps.join('/');
    if (rooted) {
        return `/${joined}`;
    }
    return joined === '' ? '.' : joined;
}

function valueOf(settings: string, key: string): readonly [string, boolean] {
    let value = '';
    let set = false;
    for (const line of settings.split('\n')) {
        const at = line.indexOf('=');
        if (at !== -1 && line.slice(0, at).trim() === key) {
            value = line.slice(at + 1).trim();
            set = true;
        }
    }
    return [value, set];
}

function belowOf(value: string): string {
    const below = clean(value.slice(2));
    return below === '.' || below === '..' || below.startsWith('../') || below.startsWith('/')
        ? ''
        : below;
}

// invariant: a line sets a key when the words before its first `=`, spaces dropped, are the key; its value is what
// follows, spaces dropped, and the last such line wins. A value under `~/` that climbs out of the home, or names the
// home itself, is below nothing.
export function placed(settings: Uint8Array, key: string): Place {
    const [value, set] = valueOf(new TextDecoder().decode(settings), key);
    if (!set || value.includes('$')) {
        return { below: '', set, whole: '' };
    }
    if (value.startsWith('~/')) {
        return { below: belowOf(value), set, whole: '' };
    }
    return { below: '', set, whole: value.startsWith('/') ? clean(value) : '' };
}
