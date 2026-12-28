import { planning } from '../../../../../kernel/call/call.ts';
import { asReading, background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import { admitting } from '../../../../device/contract/presented.ts';
import { settled } from '../../../__tests__/facts/clock.ts';
import { Desk, failing } from '../../../__tests__/facts/desk.ts';

// value: a signal that counts who listens to it still.
function counted(signal: AbortSignal): () => number {
    let listening = 0;
    const listen = signal.addEventListener.bind(signal);
    const leave = signal.removeEventListener.bind(signal);
    Object.assign(signal, {
        addEventListener: (...given: Parameters<AbortSignal['addEventListener']>) => {
            listening += 1;
            listen(...given);
        },
        removeEventListener: (...given: Parameters<AbortSignal['removeEventListener']>) => {
            listening -= 1;
            leave(...given);
        },
    });
    return () => listening;
}

describe('callers', () => {
    test('never hands a kept answer to another device', async () => {
        // Given - an answer kept, and a truth that changed since
        const desk = new Desk();
        await desk.ask();
        desk.truth = 'two';
        const far = admitting(background(), {
            channels: [],
            fingerprint: 'SHA256:a',
            name: 'laptop',
            paired: '2026-01-01T00:00:00Z',
        });

        // Then - the device has a read of its own, which the table does not keep
        const said = await desk.ask(far);
        expect(said).toBe('two');
        const next = await desk.ask();
        expect(next).toBe('one');
        expect(desk.reads).toBe(2);
    });

    test('never keeps a call that names a secret', async () => {
        // Given - such a call, that says how long it is worth showing all the same
        const desk = new Desk({ secret: true });
        await desk.ask();
        await desk.ask();

        // Then - each call reads, and nobody can follow it
        expect(desk.reads).toBe(2);
        const said = await failing(desk.watch().ended);
        expect(said).toContain('facts.not-kept');
    });

    test('leaves a hurried reading beside the table', async () => {
        // Given - an answer kept, and a job that gives its guests less time
        const desk = new Desk();
        await desk.ask();
        await desk.ask(asReading(background()));

        // Then - the job read by itself
        expect(desk.reads).toBe(2);
    });

    test('never answers a preview from the table', async () => {
        // Given - an answer kept
        const desk = new Desk();
        await desk.ask();
        const preview = planning(background());

        // Then - it is asked of the read itself, which has none
        const said = await failing(desk.ask(preview));
        expect(said).toContain('it has no plan');
    });

    test('leaves nothing on a call whose input was refused', async () => {
        // Given - a call with an input the read does not take, on a signal that counts who listens
        const desk = new Desk();
        const [context] = withCancel(background());
        const listening = counted(context.signal);
        const said = await failing(desk.ask(context, '{"size":"big"}'));
        await desk.ask(context);
        await settled();

        // Then - nobody listens any more, after the refusal nor after an answer
        expect(said).toContain('size');
        expect(listening()).toBe(0);
    });

    test('refuses to follow what is no kept read, or no input of it', async () => {
        // Given - an act, which is no read, and an input the read does not take
        const desk = new Desk();

        // Then - both are refused, and nothing was read
        const said = await failing(desk.watch({ call: 'cups.wash' }).ended);
        expect(said).toContain('facts.not-kept');
        const next = await failing(desk.watch({ input: { size: 'big' } }).ended);
        expect(next).toContain('facts.not-kept');
        await settled();
        expect(desk.reads).toBe(0);
    });
});
