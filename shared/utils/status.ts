import type { Status } from '../types';

const RANK: Record<Status, number> = { keep: 0, snoozed: 1, soon: 2, deletable: 3 };
export const worst = (statuses: Status[]) => statuses.reduce<Status>((acc, s) => RANK[s] > RANK[acc] ? s : acc, 'keep');
