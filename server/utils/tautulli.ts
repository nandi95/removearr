import type { CommandToOutput, TautulliCommand } from '../types/tautulli';
import type { MovieWatch, WatchSource } from '../types/watch';

/** @link https://github.com/Tautulli/Tautulli/wiki/Tautulli-API-Reference */
async function tautulliRequest<CMD extends TautulliCommand>(
    cmd: CMD,
    params: Record<string, string> = {}
): Promise<CommandToOutput[CMD]> {
    const body = await $fetch<any>(config.tautulliUrl, { query: { cmd, apikey: config.tautulliApiKey, ...params } });

    if (body.response.result !== 'success') throw new Error(body.response.message ?? `Failed to fetch ${cmd}`);

    return body.response.data;
}

async function getPlayedMovies() {
    const libraries = await tautulliRequest('get_libraries');
    const library = libraries.find(l => l.section_type === 'movie');

    if (!library) throw new Error('No movie library in Tautulli');

    const { data } = await tautulliRequest('get_library_media_info', {
        section_id: library.section_id,
        length: library.count,
        order_column: 'last_played',
        // the media info table is a cache: when plex re-keys items it keeps the dead keys and the collection PUT 400s
        refresh: 'true'
    });

    return data.filter(media => media.last_played);
}

export const tautulli: WatchSource = {
    // titles differ between tautulli and radarr ("Dune" vs "Dune: Part One"); year + size on disk is unique enough
    movieKey: movie => `${movie.year}-${movie.statistics.sizeOnDisk}`,
    seriesKey: series => norm(series.title),

    async fetch() {
        const [played, movieHistory, episodeHistory] = await Promise.all([
            getPlayedMovies(),
            tautulliRequest('get_history', { media_type: 'movie', length: '10000' }),
            tautulliRequest('get_history', { media_type: 'episode', length: '10000' })
        ]);

        // users who fully watched each movie, keyed by tautulli rating_key
        const watchers = new Map<number, string[]>();
        // history includes in-progress sessions; the library's last_played only updates once a session has stopped
        const lastSeen = new Map<number, number>();
        for (const entry of movieHistory.data) {
            lastSeen.set(entry.rating_key, Math.max(lastSeen.get(entry.rating_key) ?? 0, entry.stopped || entry.date));
            if (entry.watched_status !== 1) continue;
            const users = watchers.get(entry.rating_key) ?? [];
            if (!users.includes(entry.user)) users.push(entry.user);
            watchers.set(entry.rating_key, users);
        }

        const movies = new Map<string, MovieWatch>();
        for (const media of played) {
            const key = `${Number(media.year)}-${Number(media.file_size)}`;
            if (movies.has(key)) continue;
            const ratingKey = Number(media.rating_key);
            movies.set(key, {
                ratingKey,
                lastPlayed: Math.max(media.last_played ?? 0, lastSeen.get(ratingKey) ?? 0) || null,
                watchedBy: watchers.get(ratingKey) ?? []
            });
        }

        return { movies, seasons: groupIntoSeasons(episodeHistory.data) };
    }
};
