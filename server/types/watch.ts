import type { Movie } from './radarr';
import type { Series } from './sonarr';

export interface MovieWatch {
    /** Plex rating key, needed for the Plex collection sync. */
    ratingKey: number | null;
    /** Unix seconds of the last play by anyone. */
    lastPlayed: number | null;
    /** Users who fully watched it. */
    watchedBy: string[];
}

export interface WatchedSeason {
    /** Matches `WatchSource.seriesKey` of the show it belongs to. */
    showKey: string;
    seasonNumber: number;
    /**
     * Unix timestamp of the most recent activity on the season,
     * by anyone, watched in full or not.
     */
    lastActivity: number;
    /**
     * Distinct fully-watched episode numbers per user.
     */
    watchedEpisodesByUser: Record<string, Set<number>>;
}

export interface WatchData {
    /** Keyed by `WatchSource.movieKey`. Movies nobody played are absent. */
    movies: Map<string, MovieWatch>;
    seasons: WatchedSeason[];
}

/** A watch history provider. Each one identifies arr items its own way, hence the key functions. */
export interface WatchSource {
    movieKey: (movie: Movie) => string;
    seriesKey: (series: Series) => string;
    fetch: () => Promise<WatchData>;
}
