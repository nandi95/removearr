import type { CommandToOutput, TautulliCommand } from '../types/tautulli';

type ArrInit = { method?: 'PUT' | 'DELETE'; body?: Record<string, any> };

const arr = (baseURL: string, apiKey: string) => async <T>(endpoint: string, init: ArrInit = {}) =>
    $fetch<T>(endpoint, { ...init, baseURL, headers: { 'X-Api-Key': apiKey } });

export const radarrRequest = arr(config.radarrUrl, config.radarrApiKey);
export const sonarrRequest = arr(config.sonarrUrl, config.sonarrApiKey);
export const seerrRequest = arr(`${config.seerrUrl}/api/v1`, config.seerrApiKey);

/** @link https://github.com/Tautulli/Tautulli/wiki/Tautulli-API-Reference */
export async function tautulliRequest<CMD extends TautulliCommand>(
    cmd: CMD,
    params: Record<string, string> = {}
): Promise<CommandToOutput[CMD]> {
    const body = await $fetch<any>(config.tautulliUrl, { query: { cmd, apikey: config.tautulliApiKey, ...params } });

    if (body.response.result !== 'success') throw new Error(body.response.message ?? `Failed to fetch ${cmd}`);

    return body.response.data;
}
