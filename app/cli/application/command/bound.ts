import { completionOf } from '@spwn/core/engine/engine/contract/completion';
import { openOf } from '@spwn/core/engine/engine/contract/open';
import { editOf } from '@spwn/core/engine/engine/contract/preferences';
import { useOf } from '@spwn/core/engine/engine/contract/use';

// value: the calls the engine's contract declares and the command line alone binds, never an engine (plan amendment
// 82), by their names: the port declares them through the command line.
export const bound: readonly string[] = [completionOf.name, openOf.name, useOf.name, editOf.name];
