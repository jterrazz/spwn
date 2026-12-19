import type { Output, Writer } from '../../../application/gateway/output.ts';

// invariant: asked `--version` alone, the program prints the version it was built as, then the commit and its day a
// build baked in, and nothing else: it is the hello a machine's engine asks the program it keeps in the machine, which
// reads its first word. Asked with `--json`, it answers the one envelope of `--json` around the version, the commit and
// the day. Any other words are no version asked, and nothing is written.
export function versioned(
    words: readonly string[],
    said: { readonly build: string; readonly version: string },
    out: Writer,
    data: Output,
): boolean {
    if (words.length === 1 && words[0] === '--version') {
        out.write(said.build === '' ? `${said.version}\n` : `${said.version} ${said.build}\n`);
        return true;
    }
    if (words.length === 2 && words.includes('--version') && words.includes('--json')) {
        const [commit = '', day = ''] = said.build.split(' ');
        data.answer({
            call: 'engine.version',
            document: { version: said.version, commit, day },
            words: '',
        });
        return true;
    }
    return false;
}
