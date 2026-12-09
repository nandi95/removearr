export interface Movie {
    id: number;
    title: string;
    tmdbId: number;
    year: number;
    added: string;
    hasFile: boolean;
    statistics: { sizeOnDisk: number };
}

export interface TagDetailsResource {
    id: number;
    label: string;
    movieIds: number[];
}
