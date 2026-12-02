import { anatomy } from './anatomy.ts';
import type { Rule } from './rule.ts';
import { apart } from './rules/apart.ts';
import { unpatched } from './rules/builtins.ts';
import { composed } from './rules/composed.ts';
import { throughContracts } from './rules/contracts.ts';
import { doors, homed } from './rules/doors.ts';
import { loadedOnce, proved, standsAlone, throughItsApi } from './rules/emulator.ts';
import { extensionImports, handed } from './rules/extensions.ts';
import { kernelDocuments } from './rules/kernel.ts';
import { layers, purity, vocabulary } from './rules/layers.ts';
import { rooted } from './rules/oracle.ts';
import { awaited } from './rules/promises.ts';
import { declaresOnly, foldersFromTheBox, namedOnce } from './rules/realtests.ts';
import { boxRead, harnessAlone, harnessApart, markedOnce } from './rules/sandbox.ts';
import { kernelOnly, unscheduled } from './rules/schedule.ts';
import { spaces } from './rules/spaces.ts';
import { stateless } from './rules/state.ts';
import { acyclic, standalone, under, zoneOrder } from './rules/zones.ts';

// value: every border this engine holds, in the order of the oracle's catalogue, then the port's own. I-08, and the
// direction of I-05, are the toolchain's, held by the layers of the zones' `studio.config.ts`; I-11 was dropped with
// the Go's shell layers. I-18 is the port's own (PLAN-TS amendment 19), I-23 to I-26 hold the determinism the
// simulated tier stands on (TEST-SYSTEM 3.5), and I-27 keeps every file of Go under `__legacy__/` (PLAN-TS amendment
// 36). The family R holds the borders of tier R's harness (PLAN-TS amendment 61, TIER-R c7, c9, c10, c11).
export const rules: readonly Rule[] = [
    zoneOrder,
    standalone,
    acyclic,
    throughContracts,
    layers,
    purity,
    vocabulary,
    extensionImports,
    apart,
    spaces,
    under,
    handed,
    doors,
    homed,
    composed,
    proved,
    throughItsApi,
    standsAlone,
    anatomy,
    kernelDocuments,
    awaited,
    stateless,
    unscheduled,
    kernelOnly,
    rooted,
    loadedOnce,
    unpatched,
    harnessApart,
    harnessAlone,
    boxRead,
    declaresOnly,
    namedOnce,
    foldersFromTheBox,
    markedOnce,
];
