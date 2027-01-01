import type { Files } from '@spwn/core/engine/system';

// value: the files of a computer where some acts are done another way.
export const acting =
    (otherwise: (files: Files) => Partial<Files>) =>
    (files: Files): Files => {
        const own = otherwise(files);
        return new Proxy(files, {
            get: (target, key) => {
                const held: unknown = Reflect.get(own, key) ?? Reflect.get(target, key);
                return typeof held === 'function' ? (held.bind(target) as unknown) : held;
            },
        });
    };
