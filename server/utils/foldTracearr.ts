import type { LibraryItem, Stream, WatchedMedia } from '../types/tracearr';
import type { MovieWatch, WatchData, WatchedSeason } from '../types/watch';
import { norm } from './computeCandidates';

// pure module: no nitro auto-imports so it stays unit-testable outside Nitro

type Watched = { movies: WatchedMedia[]; episodes: WatchedMedia[] };

export interface TracearrPull {
    /** Current library movies and shows, for their Plex rating keys. */
    items: LibraryItem[];
    /** Sessions in progress: they only show up in the watched rows once they have stopped. */
    streams: Stream[];
    /** Everything with plays by anyone, watched in full or not. */
    anyone: Watched;
    /** What each user fully watched. */
    users: ({ name: string } & Watched)[];
}

/** Tracearr's per-title rows → the shape the library join wants. Movies key on tmdb id, shows on tvdb id. */
export default function foldTracearr(pull: TracearrPull, now = Date.now()): WatchData {
    const nowSeconds = Math.floor(now / 1000);
    // tracearr only reports the UTC day of the last play: noon is at most 12h off and shows as the right date in most timezones
    const midday = (day: string) => Math.min(Date.parse(day) / 1000 + 43200, nowSeconds);

    // ponytail: first plex copy wins; a second plex server or a 4k library needs a server/library filter here
    const ratingKeys = new Map<number, number>();
    const tmdbIds = new Map<string, number>();
    const tvdbIds = new Map<string, number>();
    for (const item of pull.items) {
        if (item.server_type !== 'plex' || !item.rating_key) continue;
        if (item.media_type === 'show' && item.tvdb_id) tvdbIds.set(item.rating_key, item.tvdb_id);
        if (item.media_type !== 'movie' || !item.tmdb_id) continue;
        tmdbIds.set(item.rating_key, item.tmdb_id);
        if (!ratingKeys.has(item.tmdb_id)) ratingKeys.set(item.tmdb_id, Number(item.rating_key));
    }

    const movies = new Map<string, MovieWatch>();
    for (const row of pull.anyone.movies) {
        if (!row.tmdb_id) continue;
        const key = String(row.tmdb_id);
        movies.set(key, {
            ratingKey: ratingKeys.get(row.tmdb_id) ?? null,
            lastPlayed: Math.max(movies.get(key)?.lastPlayed ?? 0, midday(row.last_watched_day)),
            watchedBy: []
        });
    }

    const seasons = new Map<string, WatchedSeason>();
    // rows without a show tvdb id (unmatched in plex) are skipped, which leaves the season as "keep"
    const seasonOf = (row: Pick<WatchedMedia, 'show_tvdb_id' | 'season_number'>) => {
        if (!row.show_tvdb_id || row.season_number === null) return null;
        const key = `${row.show_tvdb_id}-${row.season_number}`;
        const season = seasons.get(key)
            ?? { showKey: String(row.show_tvdb_id), seasonNumber: row.season_number, lastActivity: 0, watchedEpisodesByUser: {} };
        seasons.set(key, season);

        return season;
    };
    for (const row of pull.anyone.episodes) {
        const season = seasonOf(row);
        if (season) season.lastActivity = Math.max(season.lastActivity, midday(row.last_watched_day));
    }

    // whatever is being watched right now was last active now
    for (const stream of pull.streams) {
        if (stream.media_type === 'movie') {
            const tmdbId = tmdbIds.get(stream.rating_key ?? '');
            if (!tmdbId) continue;
            const movie = movies.get(String(tmdbId)) ?? { ratingKey: ratingKeys.get(tmdbId) ?? null, lastPlayed: 0, watchedBy: [] };
            movie.lastPlayed = nowSeconds;
            movies.set(String(tmdbId), movie);
        } else if (stream.media_type === 'episode') {
            const season = seasonOf({ show_tvdb_id: tvdbIds.get(stream.grandparent_rating_key ?? '') ?? null, season_number: stream.season_number });
            if (season) season.lastActivity = nowSeconds;
        }
    }

    // the status check compares normalised names, so identities that normalise the same ("Bob" re-added as "bob") are one watcher
    const names = new Map<string, string>();
    for (const user of pull.users) {
        const name = names.get(norm(user.name)) ?? user.name;
        names.set(norm(user.name), name);

        for (const row of user.movies) {
            const watchers = movies.get(String(row.tmdb_id))?.watchedBy;
            if (watchers && !watchers.includes(name)) watchers.push(name);
        }
        for (const row of user.episodes) {
            const season = seasonOf(row);
            if (season && row.episode_number !== null) (season.watchedEpisodesByUser[name] ??= new Set()).add(row.episode_number);
        }
    }

    return { movies, seasons: [...seasons.values()] };
}
