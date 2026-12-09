const missing: string[] = [];
const required = (key: string) => process.env[key] ?? (missing.push(key), '');
// eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing -- an empty value means not configured
const optional = (key: string) => process.env[key] || '';

const hasTracearr = !!(optional('TRACEARR_URL') && optional('TRACEARR_API_KEY'));
const hasTautulli = !!(optional('TAUTULLI_API_URL') && optional('TAUTULLI_API_KEY'));
if (!hasTracearr && !hasTautulli) missing.push('TRACEARR_URL + TRACEARR_API_KEY (or TAUTULLI_API_URL + TAUTULLI_API_KEY)');

export const config = {
    /** Where watch history comes from. Tracearr wins when both are configured. */
    watchSource: (hasTracearr ? 'tracearr' : 'tautulli') as 'tracearr' | 'tautulli',
    tracearrUrl: optional('TRACEARR_URL').replace(/\/+$/, ''),
    tracearrApiKey: optional('TRACEARR_API_KEY'),
    tautulliUrl: optional('TAUTULLI_API_URL'),
    tautulliApiKey: optional('TAUTULLI_API_KEY'),
    radarrUrl: required('RADARR_API_URL'),
    radarrApiKey: required('RADARR_API_KEY'),
    sonarrUrl: required('SONARR_API_URL'),
    sonarrApiKey: required('SONARR_API_KEY'),
    seerrUrl: required('SEER_URL'),
    seerrApiKey: required('SEER_API_KEY'),
    plexUrl: required('PLEX_URL'),
    plexServerId: required('PLEX_SERVER_ID'),
    plexToken: required('PLEX_TOKEN'),
    /** 32+ random chars, seals the login cookie */
    sessionSecret: required('SESSION_SECRET'),
    /* eslint-disable @typescript-eslint/prefer-nullish-coalescing -- empty env values must fall back too */
    deleteAfterDays: Number(process.env.DELETE_AFTER_DAYS || 14),
    cronSchedule: process.env.CRON_SCHEDULE || '0 6 * * *',
    /* eslint-enable @typescript-eslint/prefer-nullish-coalescing */
    debug: process.env.DEBUG === 'true'
};

if (missing.length) {
    // log.ts imports config, so consola isn't available here
    // eslint-disable-next-line no-console
    console.error(`Missing env: ${missing.join(', ')}`);
    process.exit(1);
}
