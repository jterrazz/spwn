import type { Extension } from '../../../../extension/extension.ts';
import { brick } from '../../../../kernel/call/call.ts';
import type { Handler } from '../../../../kernel/call/call.ts';
import { of } from '../../../../kernel/channel/channel.ts';
import type { Description } from '../../../../kernel/channel/channel.ts';
import { refused, unanswered } from '../../../host/host.ts';

// value: the channels of security, the families whose difference between two engines refuses a whole link: the
// identity of a device, what a part was granted, the permissions of this Mac and the vault.
export const guards: readonly string[] = ['device', 'grants', 'permissions', 'vault'];

// invariant: the channels of a program are the families of its far calls alone, each described and marked once, the
// four of security marked guards; a program whose wire names one document twice is refused here.
export function channels(program: readonly Handler[]): readonly Description[] {
    return of(
        program.map((handler) => handler.meta()).filter((meta) => meta.far),
        guards,
    );
}

// invariant: an act a part of the core offers is a call of the program, and the program's wire names no document
// twice; then its far calls give the families of its channels, each once.
export function judged(
    parts: readonly Extension[],
    program: readonly Handler[],
): readonly string[] {
    const acted = unanswered(parts, program);
    if (acted !== '') {
        throw refused.of(acted);
    }
    channels(program);
    return [
        ...new Set(
            program.filter((handler) => handler.meta().far).map((handler) => brick(handler.meta())),
        ),
    ];
}
