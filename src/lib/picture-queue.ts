/** Runs at most `limit` jobs at once; the others wait their turn. */
export function createQueue(limit: number): (job: () => Promise<void>) => Promise<void> {
  let running = 0;
  const waiting: Array<() => void> = [];

  return async (job) => {
    if (running < limit) running++;
    else await new Promise<void>((itsTurn) => waiting.push(itsTurn));
    try {
      await job();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else running--;
    }
  };
}
