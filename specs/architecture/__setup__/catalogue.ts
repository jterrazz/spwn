import { anatomy } from './anatomy.ts';
import type { Rule } from './rule.ts';
import { apart } from './rules/apart.ts';
import { unpatched } from './rules/builtins.ts';
import { readableReason } from './rules/cited.ts';
import { shownWhole } from './rules/commands.ts';
import { composed } from './rules/composed.ts';
import { beside, keyed } from './rules/configured.ts';
import { throughContracts } from './rules/contracts.ts';
import { described } from './rules/described.ts';
import { owedAlone, shrinking, supported, truthful } from './rules/documents.ts';
import { doors, homed } from './rules/doors.ts';
import { unread } from './rules/drafts.ts';
import { loadedOnce, proved, standsAlone, throughItsApi } from './rules/emulator.ts';
import { environment } from './rules/environment.ts';
import { custody, oneValue, recorded, spaced, surfaces } from './rules/extended.ts';
import { extensionImports, handed } from './rules/extensions.ts';
import { displays, emptiness, faces } from './rules/faced.ts';
import { coded, owned } from './rules/failures.ts';
import { doorBudget, guardNamed } from './rules/guard.ts';
import { held } from './rules/held.ts';
import { hostAwaited } from './rules/hosted.ts';
import { iconed } from './rules/iconed.ts';
import { kernelDocuments } from './rules/kernel.ts';
import { layers, purity, vocabulary } from './rules/layers.ts';
import { leavesNothing } from './rules/leftovers.ts';
import { manifests } from './rules/manifests.ts';
import { nouns } from './rules/nouns.ts';
import { orderedT06 } from './rules/ordered.ts';
import { paged } from './rules/paged.ts';
import { blocked } from './rules/pages.ts';
import { kernelAlone } from './rules/policy.ts';
import { unowned } from './rules/private.ts';
import { systemNamed } from './rules/programs.ts';
import { awaited } from './rules/promises.ts';
import { homeT01 } from './rules/proofs.ts';
import { readable } from './rules/readable.ts';
import { declaresOnly, foldersFromTheBox, namedOnce } from './rules/realtests.ts';
import { shownExists } from './rules/referenced.ts';
import { agentless, unprivileged } from './rules/root.ts';
import { boxRead, harnessAlone, harnessApart, markedOnce } from './rules/sandbox.ts';
import { kernelOnly, unscheduled } from './rules/schedule.ts';
import { skippedT05 } from './rules/skipped.ts';
import { spaces } from './rules/spaces.ts';
import { declaredInSpecifications } from './rules/specifications.ts';
import { specified } from './rules/specified.ts';
import { stateless } from './rules/state.ts';
import { still } from './rules/still.ts';
import { entriesDeclared, featured, lockdown, nestedOneWay } from './rules/store.ts';
import { toleranceT04 } from './rules/tolerance.ts';
import { treed } from './rules/treed.ts';
import { unprovedF01 } from './rules/unproved.ts';
import { unsecret } from './rules/unsecret.ts';
import { words } from './rules/words.ts';
import { acyclic, standalone, under, zoneOrder } from './rules/zones.ts';

// value: every border this engine holds. I-08, and the direction of I-05, are the toolchain's, held by the layers of
// the zones' `studio.config.ts`. I-23 to I-26 hold the determinism the simulated tier stands on, I-31 lets a proof that
// drives an emulated machine await what the machine hands it alone, I-32 keeps the drafts unread, I-33 keeps the
// retired words of `packages/test` out of its identifiers, I-35 names the root guard in one file and carries it on no
// wire, I-36 holds the door's crate to its budget, I-37 holds a suite to its one specification, I-38 keeps the names of
// the owner's own machines out of a public tree, I-39 shows a command with its program, I-40 shows only one that
// exists, and I-41 cites no plan nobody can read. K-01, K-02 and K-05 hold the configuration and the leaf, W-01 and
// W-04 root and the ssh agent, W-06 the system's programs by their path, V-04 and S-07 the extensions and the images
// beside the store, S-01 and S-02 the entries of the store and its nesting, V-02 the nouns calls are said under, S-09
// to S-12 the ledger of a document's proofs, S-08 the document of a plugin, S-13 a described document held, T-01, T-04,
// T-05 and T-06 the proofs' home, tolerance, skips and order. A-03, A-07, A-08, D-07, D-08 and E-07 hold an extension's
// one value, the API's surface, what an extension keeps, its space, a record's one owner and a fixture's stand-ins,
// read from the tree; A-04 is I-09's. D-02, D-04 and D-05 hold a unit's emptiness, a display that never fetches and the
// program's three thin faces, D-09 a window that rests; E-06 a failure and a finding written where they are declared; E-03 a failure a call lists
// that a proof ends in; P-03 the blocks of a page, one list in the kernel and the API; E-01 and E-02 a failure's owner
// and its one code, P-04 the tree one shape and P-06 a page's icon and place. The family R holds the borders of the
// cell's harness and of the suites of a cell specification.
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
    nouns,
    kernelDocuments,
    awaited,
    stateless,
    unscheduled,
    kernelOnly,
    kernelAlone,
    loadedOnce,
    unpatched,
    hostAwaited,
    harnessApart,
    harnessAlone,
    boxRead,
    declaresOnly,
    namedOnce,
    foldersFromTheBox,
    leavesNothing,
    markedOnce,
    unread,
    words,
    guardNamed,
    doorBudget,
    declaredInSpecifications,
    unowned,
    shownWhole,
    shownExists,
    readableReason,
    environment,
    keyed,
    beside,
    unprivileged,
    agentless,
    systemNamed,
    still,
    oneValue,
    surfaces,
    custody,
    spaced,
    recorded,
    unsecret,
    featured,
    lockdown,
    entriesDeclared,
    nestedOneWay,
    manifests,
    supported,
    owedAlone,
    shrinking,
    truthful,
    held,
    emptiness,
    displays,
    faces,
    specified,
    readable,
    owned,
    coded,
    treed,
    iconed,
    paged,
    described,
    blocked,
    homeT01,
    toleranceT04,
    skippedT05,
    orderedT06,
    unprovedF01,
];
