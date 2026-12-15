import { document } from '../../../../../plugin/manifest.ts';
import { askedOf } from '../../../internal/application/check.ts';

// value: what the tools of a Mac print, by the words they are run with, one print per state the tool can be in, as
// macOS 26 prints them: the fake Macs a check that names its read is run on.
const prints: ReadonlyMap<string, readonly string[]> = new Map([
    [
        'csrutil status',
        [
            'System Integrity Protection status: enabled.',
            'System Integrity Protection status: disabled.',
        ],
    ],
    ['fdesetup status', ['FileVault is On.', 'FileVault is Off.']],
    ['spctl --status', ['assessments enabled', 'assessments disabled']],
]);

// value: why one check is not read on the fake Macs, empty when it is: its read is a tool a fake Mac holds, and each
// state of that tool is read as one of its values, each state another.
function unread(given: NonNullable<ReturnType<typeof askedOf>>, name: string): string {
    const [words = []] = given.asks;
    const states = prints.get(words.join(' '));
    if (states === undefined) {
        return `${name}: no fake Mac holds \`${words.join(' ')}\``;
    }
    const read = states.map((output) => given.value([{ exit: 0, output }], new Date(0)));
    if (read.includes(undefined)) {
        return `${name}: a state of \`${words.join(' ')}\` is read as none of its values`;
    }
    return new Set(read).size === states.length
        ? ''
        : `${name}: two states of \`${words.join(' ')}\` are read as one value`;
}

// invariant: a plugin's checks, run once on the fake Macs: a document that gives checks is green only when each names
// a read, a tool a fake Mac holds, and every state of that tool is read as a value of its own by the text the check
// names for it; so a read whose words change, a value whose text changes, and a check with no read are each red. A
// document with no check is run by the run it is handed.
export function checkedRun(next: (text: string) => string): (text: string) => string {
    return (text) => {
        const [read, , refused] = document.parse('manifest', text);
        if (read === undefined || refused.length > 0) {
            return refused.error();
        }
        const checks = read.checks ?? [];
        if (checks.length === 0) {
            return next(text);
        }
        for (const check of checks) {
            const asked = check.read === undefined ? undefined : askedOf(check);
            const said =
                asked === undefined ? `${check.name}: it names no read` : unread(asked, check.name);
            if (said !== '') {
                return said;
            }
        }
        return '';
    };
}
