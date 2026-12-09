type ArrInit = { method?: 'PUT' | 'DELETE'; body?: Record<string, any> };

const arr = (baseURL: string, apiKey: string) => async <T>(endpoint: string, init: ArrInit = {}) =>
    $fetch<T>(endpoint, { ...init, baseURL, headers: { 'X-Api-Key': apiKey } });

export const radarrRequest = arr(config.radarrUrl, config.radarrApiKey);
export const sonarrRequest = arr(config.sonarrUrl, config.sonarrApiKey);
export const seerrRequest = arr(`${config.seerrUrl}/api/v1`, config.seerrApiKey);
