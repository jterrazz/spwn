import { draftText, readDraft, sameDraft } from '@spwn/core/kernel/schema/draft';

import type { Documents } from '../application/gateway/documents.ts';

// invariant: offline and native windows use the parser and source positions of the same kernel.
export const documents: Documents = { read: readDraft, same: sameDraft, edit: draftText };
