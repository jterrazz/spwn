import type { Finding, Folder } from '../../contract/finding.ts';
import { hasRunner } from '../domain/has-runner.ts';

const rules = [hasRunner];

/** Every finding of every rule over the folders given, in the order of the folders. */
export function check(folders: Folder[]): Finding[] {
    const findings: Finding[] = [];
    for (const folder of folders) {
        for (const rule of rules) {
            const finding = rule(folder);
            if (finding !== undefined) {
                findings.push(finding);
            }
        }
    }
    return findings;
}
