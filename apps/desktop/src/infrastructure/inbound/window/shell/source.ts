import type { Documents } from '../../../../application/gateway/documents.ts';
import type { Machinefile } from './drafts.ts';

// invariant: the edited document must fit through the same gate as the original.
export function renderSource(
    source: string | undefined,
    after: Machinefile,
    documents: Documents,
): string {
    const next = documents.edit(source, after);
    if (new TextEncoder().encode(next).length > 500_000) {
        throw new Error('The edited YAML exceeds 500 KB. Shorten it before saving or copying.');
    }
    return next;
}

// invariant: the draft retains a leading byte order mark. Broken UTF-8 would silently change a person's text.
export async function sourceOf(file: Pick<File, 'arrayBuffer' | 'size'>): Promise<string> {
    if (file.size > 500_000) {
        throw new Error('Choose a YAML file up to 500 KB.');
    }
    const bytes = await file.arrayBuffer();
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
}
