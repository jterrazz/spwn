import { shownAddress, userPart } from '../../../../kernel/secret/address.ts';
import type { Server } from '../../../../plugin/manifest.ts';
import { controlled, fetchedSafely, quoted } from './written.ts';

// invariant: a server is reached over https alone, from an address with no user or password before its host, and its
// words hold no control letter; its secrets are named once each, by the variable that holds them.
export function unreachedServers(servers: readonly Server[]): readonly string[] {
    return servers.flatMap((server) => {
        const said: string[] = [];
        if (server.url !== undefined && !fetchedSafely(server.url)) {
            said.push(
                `its server ${server.name} is reached at ${quoted(shownAddress(server.url))}${userPart(server.url)}, which is no plain address of https: a server is reached over https alone, with no space, no control letter and no user or password before its host`,
            );
        }
        if ((server.args ?? []).some(controlled)) {
            said.push(
                `its server ${server.name} is started with a word that holds a control letter`,
            );
        }
        const envs = (server.secrets ?? []).map((secret) => secret.env);
        if (envs.some((env, at) => envs.indexOf(env) !== at)) {
            said.push(`its server ${server.name} names one variable for two secrets`);
        }
        return said;
    });
}
