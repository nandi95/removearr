/** A Plex show's TVDB id: newer agents list it in `Guid`, the legacy TheTVDB agent puts it in `guid`. */
export function tvdbIdOf(show: { guid?: string; Guid?: { id: string }[] }) {
    const id = show.Guid?.find(g => g.id.startsWith('tvdb://'))?.id ?? show.guid;
    const match = id?.match(/^(?:tvdb|com\.plexapp\.agents\.thetvdb):\/\/(\d+)/);

    return match ? Number(match[1]) : null;
}
