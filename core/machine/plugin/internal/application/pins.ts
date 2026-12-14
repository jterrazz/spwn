import { documentsOf } from '../../../../extension/filed.ts';
import { strict } from '../../../../extension/strict.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { wire } from '../../../../kernel/schema/schema.ts';
import { itemIn, itemName } from '../domain/item.ts';
import { plain } from '../domain/tools.ts';
import type { Policies } from './resolving.ts';

// value: the key of a Machinefile that says the chain's policy over managers (ADR-030), the two keys it replaced,
// refused with the words of the new one, and the key of its accounts.
export const managersKey = 'managers';
export const retiredPolicy: readonly string[] = ['prefer', 'deny'];
export const accountsKey = 'accounts';

// value: the refusal of a key of the policy ADR-030 moved under `managers`, by the words of the key to write instead.
export function retiredRefusal(name: string): Error {
    return new Error(
        `\`${name}\` is no key of a Machinefile now: the policy over managers is written under \`managers:\`, \`managers: { ${name}: [...] }\` (ADR-030)`,
    );
}

// value: every manager a file may name in its policy: the nine ADR-021 names, those this build compiles a provider
// for and those it does not yet, so a file written for the managers to come reads now, and a manager it names that
// no provider here installs is one no plugin of this build can be resolved to.
const managerWord = wire.words('apt', 'brew', 'bun', 'cask', 'mas', 'mise', 'pkg', 'script', 'uv');

// value: the document of `managers:`: the order of managers on this chain (`prefer`), and those never used (`deny`),
// each by its keys.
export const managersDocument = wire.document('Managers', {
    deny: wire.sometimes(wire.list(managerWord)),
    prefer: wire.sometimes(wire.list(managerWord)),
});

type Managers = { readonly prefer?: readonly string[]; readonly deny?: readonly string[] };

// value: one entry of `plugins:`: a plugin by its Library name, or, for that one item, a name pinned to one manager
// (`via`) and the version asked of it.
export type Entry = { readonly name: string; readonly via?: string; readonly version?: string };

const pinDocument = wire.document('PluginPin', {
    name: wire.text(),
    via: wire.sometimes(managerWord),
    version: wire.sometimes(wire.text()),
});

// value: the document of `plugins:` as the wire reads it: a list whose entries `entriesOf` reads one by one, since an
// entry is a name or a pin.
export const pluginsDocument = wire.list(wire.any());

// invariant: an entry of `plugins:` is a Library name; an item named by its manager, `{ cask: tailscale-app }` (N1),
// read as the name `cask:tailscale-app` pinned to that manager; or a map that names one with `name` and may pin it with
// `via` and `version`, and nothing else: a key no pin has, a manager no file may name, a version that is no plain version
// (one a manager would read as a path or a reference), or a value of another kind refuses the whole document.
export function entriesOf(listed: readonly unknown[]): readonly Entry[] {
    return listed.map((one, at) => {
        if (typeof one === 'string') {
            return { name: one };
        }
        const item = itemIn(one);
        if (typeof item === 'string') {
            throw new TypeError(`plugins[${String(at)}]: ${item}`);
        }
        if (item !== undefined) {
            return { name: itemName(item), via: item.manager };
        }
        try {
            const pin = strict(JSON.stringify(one), pinDocument);
            if (pin.name === '') {
                throw new Error('the pin names no plugin');
            }
            if (pin.version !== undefined && !plain(pin.version)) {
                throw new Error(
                    `the version ${JSON.stringify(pin.version)} is no plain version: letters, digits and \`._+-\`, from a letter or a digit`,
                );
            }
            return pin;
        } catch (error) {
            const said = error instanceof Error ? error.message : String(error);
            throw new Error(`plugins[${String(at)}]: ${said}`, { cause: error });
        }
    });
}

// value: the entries a raw document of `plugins:` lists; none for none.
export function entriesIn(raw: string | undefined): readonly Entry[] {
    return raw === undefined || raw === '' || raw === 'null'
        ? []
        : entriesOf(strict(raw, pluginsDocument));
}

// value: the accounts a file names under `accounts:`, by their names; none for none or for a document that is no map.
function accountsIn(raw: string | undefined): readonly string[] {
    if (raw === undefined || raw === '' || raw === 'null') {
        return [];
    }
    const read: unknown = JSON.parse(raw);
    return typeof read === 'object' && read !== null && !Array.isArray(read)
        ? Object.keys(read)
        : [];
}

function managersIn(raw: string | undefined): Managers {
    return raw === undefined || raw === '' || raw === 'null' ? {} : strict(raw, managersDocument);
}

// value: the policy the documents of a file give, each read by its key: the order of `managers.prefer`, the managers
// of `managers.deny`, and the pin of each plugin `plugins:` pins.
export function policiesFrom(documents: (key: string) => string | undefined): Policies {
    const managers = managersIn(documents(managersKey));
    return {
        accounts: accountsIn(documents(accountsKey)),
        deny: managers.deny ?? [],
        pins: new Map(
            entriesIn(documents('plugins'))
                .filter((one) => one.via !== undefined || one.version !== undefined)
                .map((one) => [
                    one.name,
                    {
                        ...(one.via === undefined ? {} : { via: one.via }),
                        ...(one.version === undefined ? {} : { version: one.version }),
                    },
                ]),
        ),
        prefer: managers.prefer ?? [],
    };
}

// invariant: the policy a plan of the file reads its managers by is the file's own, from its chain and nothing
// outside it: the order of `managers.prefer`, the managers of `managers.deny`, and the pin of each plugin `plugins:` pins.
export function policiesOf(context: Context): Policies {
    const documents = documentsOf(context);
    return policiesFrom((key) => documents.get(key));
}
