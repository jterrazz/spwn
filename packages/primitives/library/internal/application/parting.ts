import { itemsOf, scalarsOf } from '../domain/parts.ts';
import { size, sourceOf } from './drafting.ts';
import type { Verdict } from './gateway/gateways.ts';

type Given = NonNullable<Verdict['given']> extends ReadonlyMap<string, infer One> ? One : never;

const lists: ReadonlySet<string> = new Set(['packs', 'plugins']);

function namesIn(given: Given | undefined): readonly string[] | undefined {
    return given === undefined
        ? []
        : itemsOf(given.document, sourceOf(given.file))?.map(
              (one) => one.name?.toString() ?? one.item,
          );
}

function amountsIn(given: Given | undefined): readonly string[] {
    return given === undefined
        ? []
        : scalarsOf(given.document).map(([key, value]) => `${key} ${String(value)}`);
}

// value: what one key gave and gives no more, in words; none when all it gave is still there.
function partingOf(key: string, was: Given, is: Given | undefined): readonly string[] {
    const isList = lists.has(key);
    const [had, has] = isList
        ? [namesIn(was), namesIn(is)]
        : [amountsIn(was), amountsIn(is)].map((one) => (key === size ? one : undefined));
    if (had === undefined || has === undefined) {
        return was.document === is?.document ? [] : [`\`${key}\``];
    }
    const gone = had.filter((one) => !has.includes(one));
    return gone.length === 0 ? [] : [`${key} ${gone.join(', ')}`];
}

// value: what a file took from its old parent and takes no more, key by key, in words.
export function partings(
    name: string,
    { after, before }: { readonly after: Verdict; readonly before: Verdict },
): readonly string[] {
    return [...(before.given ?? [])].flatMap(([key, was]) =>
        was.file === name ? [] : partingOf(key, was, after.given?.get(key)),
    );
}
