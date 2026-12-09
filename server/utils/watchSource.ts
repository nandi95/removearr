import type { WatchSource } from '../types/watch';

export const watchSource: WatchSource = config.watchSource === 'tracearr' ? tracearr : tautulli;
