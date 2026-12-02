import type { Configuration, Sections } from '../../internal/application/gateway/configuration.ts';

// value: a configuration held in memory: the sections a file would hold.
export function heldConfiguration(sections: Sections): Configuration {
    return { file: async () => await Promise.resolve(sections) };
}
