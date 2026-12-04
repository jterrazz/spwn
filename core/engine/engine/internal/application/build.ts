import { api } from '../../../../extension/extension.ts';
import type { Extension } from '../../../../extension/extension.ts';
import { status } from '../../../host/host.ts';
import { nowhere } from '../../../host/calls.ts';
import { noExtension } from '../../contract/extensions.ts';
import type { Build, ListedExtension, ListedPage } from '../../contract/extensions.ts';

function pagesOf(given: Extension): readonly ListedPage[] {
    const { outline } = given;
    return [
        ...(outline?.pages ?? []).map((shown) => ({
            id: shown.id,
            title: shown.title,
            icon: shown.icon,
            order: shown.order,
            pattern: '',
            call: '',
        })),
        ...(given.pages ?? []).map((shown) => ({
            id: shown.id,
            title: shown.title,
            icon: shown.icon,
            order: shown.order,
            pattern: shown.pattern,
            call: shown.answers,
            ...(shown.code === undefined || shown.code === '' ? {} : { code: shown.code }),
        })),
    ];
}

function actsOf(given: Extension): Pick<ListedExtension, 'calls' | 'kinds'> {
    const { outline } = given;
    return {
        kinds: [...(outline?.kinds ?? []), ...(given.kinds ?? []).map((kind) => kind.name)],
        calls: [
            ...(outline?.calls ?? []),
            ...(given.calls ?? []).map((bound) => bound(nowhere).meta().name),
        ],
    };
}

function readsOf(given: Extension): Pick<ListedExtension, 'checks' | 'keys'> {
    const { outline } = given;
    return {
        keys: [...(outline?.keys ?? []), ...(given.keys ?? []).map((key) => key.name)],
        checks: [...(outline?.checks ?? []), ...(given.checks ?? []).map((check) => check.name)],
    };
}

// invariant: an extension is listed as it gives itself, every name in the order it declares them, an outline's names
// first, as Go's `Engine.List` writes them; its keys in the order Go writes them.
function listedOf(given: Extension): ListedExtension {
    const { calls, kinds } = actsOf(given);
    const { checks, keys } = readsOf(given);
    return {
        name: given.name,
        summary: given.summary,
        status: status(given),
        grants: [...(given.grants ?? [])],
        kinds,
        calls,
        keys,
        pages: pagesOf(given),
        checks,
        jobs: (given.jobs ?? []).map((job) => job.name),
        histories: (given.histories ?? []).map((history) => history.name),
    };
}

// value: the extensions of this build, as the program listed them, and the extension API it speaks.
export function build(extensions: readonly Extension[]): Build {
    return { api, extensions: extensions.map(listedOf) };
}

// invariant: one extension is shown as the listing shows it, found by the name it gives itself.
export function shownExtension(extensions: readonly Extension[], name: string): ListedExtension {
    const found = build(extensions).extensions.find((one) => one.name === name);
    if (found === undefined) {
        throw noExtension.of(name);
    }
    return found;
}
