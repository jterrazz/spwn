import type { Context } from '../../../../kernel/confirmation/context.ts';
import { editDistance } from '../../../../kernel/schema/schema.ts';
import { notInstalled, unknown } from '../../contract/modes.ts';
import type { Library } from './gateway/gateway.ts';

export async function missingPlugin(
    context: Context,
    library: Library,
    subject: string,
): Promise<Error> {
    const [name = ''] = subject.split(',', 1);
    if (name.length > 256) {
        return unknown.of(subject);
    }
    const names = await library.plugins(context, () => undefined).catch(() => []);
    const ranked = names
        .map((plugin) => {
            const compared = name.includes('/') ? plugin : (plugin.split('/').at(-1) ?? plugin);
            return { plugin, edits: editDistance(name, compared) };
        })
        .toSorted(
            (left, right) => left.edits - right.edits || left.plugin.localeCompare(right.plugin),
        );
    const suggested = ranked
        .slice(0, 3)
        .map((one) => one.plugin)
        .join(', ');
    if (suggested === '') {
        return unknown.of(subject);
    }
    return unknown.of(`${subject}. Did you mean ${suggested}?`, suggested);
}

// invariant: a plugin a machine carries is named as its record holds it, or by the bare last word of that name when one
// record alone holds a plugin of it (LA-L9 read finding 3): after `install git` recorded `@spwn/git`, `remove git`,
// `update git` and `move git` act on it. A bare name two records hold, or none, stays as typed, and is refused as not
// installed. The Library's names are read the same way.
export function namedIn(held: readonly string[], given: readonly string[]): string[] {
    return given.map((one) => {
        if (one.includes('/') || held.includes(one)) {
            return one;
        }
        const sourced = held.filter((name) => name.endsWith(`/${one}`));
        return sourced.length === 1 ? (sourced[0] ?? one) : one;
    });
}

// value: the names given, as the records of a machine hold its plugins.
export function recordNamed(
    records: readonly { readonly plugin: string }[],
    given: readonly string[],
): string[] {
    return namedIn(
        records.map((record) => record.plugin),
        given,
    );
}

// invariant: a name no record of the machine holds is refused as not installed, the first of them named.
export function recorded(
    records: readonly { readonly plugin: string }[],
    names: readonly string[],
): void {
    const missing = names.find((name) => !records.some((record) => record.plugin === name));
    if (missing !== undefined) {
        throw notInstalled.of(missing);
    }
}

// invariant: a plugin is named as the Library holds it, or by the bare last word of that name when one source alone
// holds a plugin of it (LA-L8 F4): `git` is `@spwn/git` while no other source holds a `git`. A bare name two sources
// hold, or none, stays as typed, and is refused as no plugin of the Library.
export async function sourcedNames(
    context: Context,
    library: Library,
    given: string,
): Promise<readonly string[]> {
    const wanted = given.split(/\s+/u).filter((one) => one !== '');
    if (wanted.every((one) => one.includes('/'))) {
        return wanted;
    }
    return namedIn(await library.plugins(context), wanted);
}
