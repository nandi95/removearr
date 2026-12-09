/** GET /users — a Tracearr identity, which may span several server accounts. */
export interface TracearrUser {
    id: string;
    username: string;
    /** Display name; a Tautulli import fills it with the Tautulli friendly name. */
    identity_name: string | null;
}

/** GET /watched-media — one row per title with recorded plays. */
export interface WatchedMedia {
    tmdb_id: number | null;
    show_tvdb_id: number | null;
    season_number: number | null;
    episode_number: number | null;
    /** UTC date, YYYY-MM-DD. */
    last_watched_day: string;
}

/** GET /recently-added — despite the name, every item currently in the library. */
export interface LibraryItem {
    server_type: string;
    media_type: string;
    tmdb_id: number | null;
    tvdb_id: number | null;
    rating_key: string | null;
}

/** GET /streams — a session playing or paused right now. Its provider ids are often still null, the rating keys are not. */
export interface Stream {
    media_type: string;
    rating_key: string | null;
    /** The show, for an episode. */
    grandparent_rating_key: string | null;
    season_number: number | null;
}
