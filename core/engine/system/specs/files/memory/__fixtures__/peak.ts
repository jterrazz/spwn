import { existsSync, readFileSync } from 'node:fs';

// value: the most memory this program held, in kibibytes: Linux's own count of this program's pages, since its usage
// of resources keeps the most its parent held when it was started; that usage elsewhere.
export function peak(): number {
    const status = existsSync('/proc/self/status') ? readFileSync('/proc/self/status', 'utf8') : '';
    const most = /^VmHWM:\s+(\d+) kB$/mu.exec(status)?.[1];
    return most === undefined ? process.resourceUsage().maxRSS : Number(most);
}
