import { OWN } from './own.ts';
import { PREVIEWS } from './previews.ts';
import { PROVEN } from './proven.ts';
import type { RawFile } from './shapes.ts';

export const SECTORS: readonly string[] = [
    'Dev',
    'Design',
    'Video',
    'Finance',
    'Support',
    'Sales',
    'Research',
    'Ops',
];

// value: every Machinefile of the demo, in its order.
export const FILES: readonly RawFile[] = [...PROVEN, ...PREVIEWS, ...OWN];
