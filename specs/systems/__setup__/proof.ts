import { messageOf } from './refused.ts';

// value: what an act refused, in its words, or `answered` for an act that was not refused.

export function refusal(act: () => unknown): string {
    try {
        act();
    } catch (error) {
        return messageOf(error);
    }
    return 'answered';
}

export function words(run: string): string[] {
    return run.split(/\s+/u).filter((word) => word !== '');
}

export function unproven(argv: string, system: string): string {
    return `nobody has proven what \`${argv}\` answers on ${system}: add a case`;
}
