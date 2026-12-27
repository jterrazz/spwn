import {
    Document,
    label,
    link,
    object,
    optional,
    required,
} from '../../../../kernel/schema/schema.ts';
import { filled, references } from '../../../../plugin/words.ts';

// value: a plugin pack as a source holds it, `packs/<name>.yaml`: the plugins it names, in their order.
export type Pack = {
    readonly title?: string;
    readonly summary: string;
    readonly plugins: readonly string[];
};

// invariant: a pack names plugins and nothing else: no setting, since two packs giving one value differently would
// need a merge the chain of files refuses, and no pack, since a pack does not nest. Any other key refuses it whole.
export const packDocument = new Document<Pack>({
    kind: 'pack',
    root: object(
        'a plugin pack',
        'A set of plugins grouped by what they are for, each by its Library name.',
        {
            summary: required(filled, 'One sentence, which the store shows.', label),
            title: optional(
                filled,
                'The name a person reads, when the file name is not it.',
                label,
            ),
            plugins: required(
                references,
                "The plugins it puts on a machine, each by its Library name: `'@spwn/git'` for one that ships with Spwn.",
                link,
            ),
        },
    ),
});
