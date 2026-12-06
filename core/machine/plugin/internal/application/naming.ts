import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Library } from './gateway/gateway.ts';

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
    const held = await library.plugins(context);
    return wanted.map((one) => {
        if (one.includes('/') || held.includes(one)) {
            return one;
        }
        const sourced = held.filter((name) => name.endsWith(`/${one}`));
        return sourced.length === 1 ? (sourced[0] ?? one) : one;
    });
}
