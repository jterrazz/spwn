import type { Output, Writer } from '../../../application/gateway/output.ts';

// invariant: asked `--version` alone, the program prints the version it was built as, then the commit and its day a
// build baked in, and nothing else: it is the hello a machine's engine asks the program it keeps in the machine, which
// reads its first word. Asked with `--json`, it answers the one envelope of `--json` around the version, the commit and
// the day. Asked last after the words of a command, it answers the same, with Spwn closed as open; before a lone `--`
// or any other word or flag, no version is asked, and nothing is written.
export function versioned(
    words: readonly string[],
    said: { readonly build: string; readonly version: string },
    out: Writer,
    data: Output,
): boolean {
    const asked = words.filter((word) => word !== '--json');
    if (asked.at(-1) !== '--version' || asked.slice(0, -1).some((word) => word.startsWith('-'))) {
        return false;
    }
    if (asked.length === words.length) {
        out.write(said.build === '' ? `${said.version}\n` : `${said.version} ${said.build}\n`);
        return true;
    }
    const [commit = '', day = ''] = said.build.split(' ');
    data.answer({
        call: 'engine.version',
        document: { version: said.version, commit, day },
        words: '',
    });
    return true;
}
