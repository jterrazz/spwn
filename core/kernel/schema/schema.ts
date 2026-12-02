export type { Closed, Variant } from './closed.ts';
export { openText, variantsOf, wordsOf } from './closed.ts';
export type { Carried, DocumentOf, Sometimes, Wired } from './describe.ts';
export { describe, wire } from './describe.ts';
export type { Change, Difference } from './diff.ts';
export { breaks, diff, report, says } from './diff.ts';
export { generate, print } from './generate.ts';
export type { Mutation } from './mutations.ts';
export { generated, mutations } from './mutations.ts';
export type { Form, Words } from './node.ts';
export {
    Fault,
    mapping,
    Node,
    nothing,
    number,
    Refusal,
    Refusals,
    sequence,
    text,
    yesNo,
} from './node.ts';
export type { Check, Described, Fields, ReadOf } from './object.ts';
export { Document, object, rule } from './object.ts';
export type { Property } from './properties.ts';
export { exercises, onASystem } from './properties.ts';
export { bites } from './proof.ts';
export type {
    Across,
    Choice,
    Field,
    Hint,
    Limit,
    Meaning,
    Presence,
    Role,
    Shape,
} from './shape.ts';
export {
    always,
    effect,
    fallback,
    label,
    link,
    oneOf,
    roleWord,
    sometimes,
    wireShape,
} from './shape.ts';
export { deepest, largest } from './tree.ts';
export type { Bound, Group, ListRule, StringRule, Type, Word } from './types.ts';
export {
    arm,
    atLeast,
    bool,
    defaulted,
    enumOf,
    exactlyOne,
    list,
    maybe,
    nonEmpty,
    optional,
    pattern,
    required,
    retired,
    string,
    unique,
} from './types.ts';
