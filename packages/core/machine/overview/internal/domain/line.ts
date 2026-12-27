import { kept } from '../../../../kernel/secret/screen.ts';
import type { Line } from '../../contract/overview.ts';

// invariant: a page whose line cannot be read still says one, so that the menu bar never shows a hole; what refused
// it is screened, since a tool wrote it.
export function unsaid(page: string, title: string, cause: unknown): Line {
    const why = cause instanceof Error ? cause.message : String(cause);
    return { page, title, says: `could not be read: ${kept(why)}` };
}
