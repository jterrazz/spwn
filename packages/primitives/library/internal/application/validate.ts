import type { Context } from '@spwn/core/kernel/confirmation/context';

import type { Validated } from '../../contract/documents.ts';
import { invalid } from '../../contract/modes.ts';
import type { Filesystem } from '../../contract/ports.ts';
import { fileOf, references, said, takesBack } from '../domain/layout.ts';
import type { Fault } from '../domain/layout.ts';
import { Name, named, resolved, shipped } from '../domain/name.ts';
import type { Sources } from './gateway/gateways.ts';
import { read } from './layout.ts';
import { found, pinnedOf, readFailure } from './reading.ts';

// value: what a check reads: the tree, the source a bare name in it reads in, the one file it judges alone, empty for
// every file, and what the refusal names.
type Checked = {
    readonly from: string;
    readonly only: string;
    readonly tree: Filesystem;
    readonly within: string;
};

// value: whether a name a check is given is a folder he names rather than a name of the Library.
function isFolder(written: string): boolean {
    return !written.startsWith('@') && (/[/\\]/u.test(written) || written.startsWith('.'));
}

async function checked(sources: Sources, context: Context, written: string): Promise<Checked> {
    if (written === '') {
        return { from: '', only: '', tree: sources.yours.tree(), within: 'yours' };
    }
    if (isFolder(written)) {
        try {
            const tree = await sources.yours.folder(context, written);
            return { from: '', only: '', tree, within: written };
        } catch (error) {
            throw readFailure({ name: written }, error);
        }
    }
    const { entry, name, pinned } = await found(sources, context, written);
    const { tree } = pinned;
    return { from: name.source, only: fileOf(entry), tree, within: name.listed() };
}

// value: a name a file gives, the source the file is of, and that source's files.
type Given = { readonly from: string; readonly own: Filesystem; readonly reference: string };

// value: what is wrong with a name a file gives, read from the file's own source; empty when it names a file that is
// there.
export async function reaches(sources: Sources, context: Context, given: Given): Promise<string> {
    const { from, own, reference } = given;
    let target: Name;
    try {
        target = resolved(named(reference), from);
    } catch {
        return '';
    }
    let tree = own;
    if (target.source !== from) {
        try {
            ({ tree } = await pinnedOf(sources, context, target));
        } catch {
            return `names \`${reference}\`, and this Mac follows no source \`${target.source}\``;
        }
    }
    const [entries] = await read(context, tree);
    if (!entries.some((entry) => entry.base === target.base)) {
        return `names \`${reference}\`, which ${new Name(target.source, target.base).listed()} does not hold`;
    }
    return '';
}

export const unsigned =
    '`removed-by` is kept for the plugins that ship inside Spwn, whose files are signed with the app: remove the line, and say in the summary what the script leaves';

// invariant: a check reads files or a folder whole, judges every file the layout answers and every name it gives, and
// refuses with every fault, each by its file; a check of one name judges that one file alone.
export async function validated(
    sources: Sources,
    context: Context,
    written: string,
): Promise<Validated> {
    const { from, only, tree, within } = await checked(sources, context, written);
    const [every, faultsOf] = await read(context, tree);
    const entries = only === '' ? every : every.filter((entry) => fileOf(entry) === only);
    const faults: Fault[] =
        only === ''
            ? [...faultsOf]
            : entries.flatMap((entry) => entry.faults.map((says) => ({ file: only, says })));
    for (const entry of entries.filter((one) => one.unread !== true)) {
        let raw: Uint8Array;
        try {
            raw = await tree.read(context, fileOf(entry));
        } catch (error) {
            throw readFailure({ name: fileOf(entry) }, error);
        }
        if (from !== shipped && takesBack(entry.kind, raw)) {
            faults.push({ file: fileOf(entry), says: unsigned });
        }
        for (const reference of references(raw)) {
            const says = await reaches(sources, context, { from, own: tree, reference });
            if (says !== '') {
                faults.push({ file: fileOf(entry), says });
            }
        }
    }
    if (faults.length > 0) {
        throw invalid.of(`${within}\n${faults.map((fault) => said(fault)).join('\n')}`);
    }
    return { checked: entries.length };
}
