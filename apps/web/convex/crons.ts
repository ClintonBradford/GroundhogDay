import { cronJobs } from 'convex/server';
import { internal } from './_generated/api';

const crons = cronJobs();

// Clear worlds with no commands or visits for a week (cleanup.ts).
crons.daily('clear inactive worlds', { hourUTC: 11, minuteUTC: 0 }, internal.cleanup.reap, {});

export default crons;
