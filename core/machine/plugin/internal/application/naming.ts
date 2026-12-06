import type { Context } from '../../../../kernel/confirmation/context.ts';
import { notInstalled } from '../../contract/modes.ts';
import type { Library } from './gateway/gateway.ts';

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
