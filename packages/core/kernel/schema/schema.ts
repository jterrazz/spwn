export { editDistance } from './wording.ts';
export { openText, variantsOf, wordsOf } from './closed.ts';
export type { Carried, Holding, Named, Whole, Wired } from './described.ts';
export { describe, shapeDocument, wholeOf, wire } from './described.ts';
export type { Change, Difference } from './diff.ts';
export { breaks, diff, report, says } from './diff.ts';
export { Document } from './document.ts';
export type { Fault, Words } from './fault.ts';
export { generate, print } from './generate.ts';
export { generated } from './mutations.ts';
export type { Form } from './node.ts';
export { Node } from './node.ts';
export { Refusals } from './refusals.ts';
export type { Described } from './object.ts';
export { object, rule } from './object.ts';
export type { Property } from './properties.ts';
export { exercises } from './properties.ts';
export { bites } from './proof.ts';
export type { Field, Limit, Presence, Shape } from './shape.ts';
export { always, effect, fallback, label, link, sometimes, wireShape } from './shape.ts';
export { largest } from './tree.ts';
export type { Plain } from './values.ts';
export { plain } from './values.ts';
export type { Type } from './typed.ts';
export {
    arm,
    atLeast,
    bool,
    defaulted,
    enumOf,
    exactlyOne,
    list,
    map,
    maybe,
    nonEmpty,
    optional,
    orOne,
    pattern,
    required,
    string,
    unique,
} from './typed.ts';
