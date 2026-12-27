// value: the face `@spwn/core/extension`: everything an extension is written with, and nothing else. It is closed:
// every type its signatures name, and every value needed to build one, is given here, so an extension imports this
// face, its display face and itself (I-09).
export { adapted, applies, chainOf, on, resolve } from './adapter.ts';
export type { Adapted, Adapter, Adapting, On } from './adapter.ts';
export * from './bind.ts';
export * from './command.ts';
export type * from './concepts.ts';
export * from './extension.ts';
export * from './key.ts';
export * from './machine.ts';
export * from './page.ts';
export * from './scoped.ts';
export * from './vocabulary.ts';
export { pasted } from '../kernel/step/pasted.ts';
// value: the name a command a sentence composes must start with, so it works when copied: `${program} machines list`.
export { program } from '../kernel/configuration/place.ts';
export { strict } from './strict.ts';
// value: how an act that waits for a person says where it is: the steps it begins and what the one that runs shows them,
// what its programs say as they come, and a context it can end by itself.
export { hearingOn } from '../kernel/call/hearing.ts';
export type { Hearing } from '../kernel/call/hearing.ts';
export { progressOf } from '../kernel/call/progress.ts';
export type { Progress, Shown } from '../kernel/call/progress.ts';
export { withCancel } from '../kernel/confirmation/context.ts';
