import { clock, holding, line } from '../../../../outbound/engine/fleet/__tests__/bench.ts';
import { textOf } from '../../../../outbound/engine/fleet/asked.ts';
import { engineFleet } from '../../../../outbound/engine/fleet/fleet.ts';
import { actsOf } from '../../../../outbound/engine/watched.ts';
import type { Heard } from '../../../../outbound/engine/watched.ts';
import { later } from './later.ts';

// value: an engine that cannot tell beforehand what a file of its person installs, nor what it gives: the sheet then
// value: only makes the computer.
const UNTOLD = line({ failure: { code: 'machinefile.unread', when: 'the file cannot be read' } });

type Answering = (file: string) => Heard | undefined;

// value: an engine with the files of a Library: what it answers to the preview of one and to its page, both nothing to
// value: wait for unless a proof says so, `undefined` left without an answer.
export function libraryEngine(
    name: string,
    {
        others = [],
        preview = () => UNTOLD,
        show = () => UNTOLD,
    }: {
        readonly others?: readonly string[];
        readonly preview?: Answering;
        readonly show?: Answering;
    } = {},
) {
    const engine = holding();
    const [first, second] = [
        Promise.withResolvers<undefined>(),
        Promise.withResolvers<undefined>(),
    ];
    const files = [name, ...others].map((one) => ({ name: one, summary: 'A site to try' }));
    const answers: Readonly<Record<string, Answering>> = {
        'machinefile.preview': preview,
        'machinefile.show': show,
    };
    const sources = [{ source: 'yours', kinds: [{ kind: 'machinefile', files }] }];
    const fleet = engineFleet({
        acts: actsOf(),
        timer: clock(),
        transport: later((call, input, tell, word) => {
            if (call === 'machines.create') {
                (engine.of(call).length === 0 ? first : second).resolve(undefined);
            }
            if (call === 'machines.list') {
                tell(line({ answer: { machines: [] } }));
            } else if (call === 'devices.list') {
                tell(line({ answer: { devices: [] } }));
            } else if (call === 'library.list') {
                tell(line({ answer: { sources } }));
            } else if (call === 'engine.status') {
                tell(line({ answer: { open: true, pid: 12, since: '2026-12-13T10:00:00Z' } }));
            }
            const heard = answers[call]?.(textOf(input, 'machinefile') ?? '');
            if (heard !== undefined) {
                tell(heard);
            }
            return engine.transport(call, input, tell, word);
        }),
    });
    return { engine, fleet, first: first.promise, second: second.promise };
}
