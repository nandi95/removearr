import type { LibraryItem, Stream, TracearrUser, WatchedMedia } from '../types/tracearr';
import type { WatchData, WatchSource } from '../types/watch';

/** @link https://docs.tracearr.com/api */
const tracearrRequest = async <T>(path: string, query: Record<string, string | number | undefined> = {}) => $fetch<T>(path, {
    baseURL: `${config.tracearrUrl}/api/v2/public`,
    headers: { Authorization: `Bearer ${config.tracearrApiKey}` },
    query
});

/** Most v2 lists are cursor paged, this follows one to the end. */
async function tracearrList<T>(path: string, query: Record<string, string | number | undefined>): Promise<T[]> {
    const rows: T[] = [];
    let cursor: string | undefined;

    do {
        const page = await tracearrRequest<{ data: T[]; meta: { nextCursor: string | null } }>(path, { ...query, cursor });
        rows.push(...page.data);
        cursor = page.meta.nextCursor ?? undefined;
    } while (cursor);

    return rows;
}

// /history has timestamps but pages 100 plays at a time; /watched-media is one row per title, 1000 a page.
// scoped to a user it answers "what did they finish", unscoped "what did anyone touch"
const watched = async (mediaType: 'movie' | 'episode', userId?: string) => tracearrList<WatchedMedia>('/watched-media', {
    media_type: mediaType,
    min_state: userId ? 'watched' : 'partial',
    user_id: userId,
    pageSize: 1000
});

async function pull(): Promise<WatchData> {
    const [accounts, movieItems, showItems, streams, movies, episodes] = await Promise.all([
        // removed users too: what they watched before leaving still counts
        tracearrList<TracearrUser>('/users', { include_removed: 'true', pageSize: 100 }),
        tracearrList<LibraryItem>('/recently-added', { media_type: 'movie', pageSize: 100 }),
        tracearrList<LibraryItem>('/recently-added', { media_type: 'show', pageSize: 100 }),
        tracearrRequest<{ data: Stream[] }>('/streams'),
        watched('movie'),
        watched('episode')
    ]);

    // one user at a time: tracearr computes each list on a small db pool
    const users = [];
    for (const account of accounts) {
        const [userMovies, userEpisodes] = await Promise.all([watched('movie', account.id), watched('episode', account.id)]);
        users.push({ name: account.identity_name ?? account.username, movies: userMovies, episodes: userEpisodes });
    }

    return foldTracearr({ items: [...movieItems, ...showItems], streams: streams.data, anyone: { movies, episodes }, users });
}

// tracearr allows 240 requests a minute and a pull costs two per user plus a handful, while the ui asks for the
// library several times per page view: callers share one pull, kept for a minute
let cached: { at: number; data: Promise<WatchData> } | null = null;

export const tracearr: WatchSource = {
    movieKey: movie => String(movie.tmdbId),
    seriesKey: series => String(series.tvdbId),

    async fetch() {
        if (!cached || Date.now() - cached.at > 60_000) {
            const entry = { at: Date.now(), data: pull() };
            cached = entry;
            // a failed pull must not be served for a minute
            entry.data.catch(() => {
                if (cached === entry) cached = null;
            });
        }

        return cached.data;
    }
};
