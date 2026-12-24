// Beklemelerin saati. Denemeler kendi saatini verir, gerçek saniyeleri beklemez.
export interface Clock {
  now(): number;
  /** `run` süre dolunca bir kez çalışır. Dönen işlev beklemeyi bırakır. */
  after(ms: number, run: () => void): () => void;
}
export const realClock = (now: () => number): Clock => ({
  now,
  after(ms, run) {
    const timer = setTimeout(run, ms);
    return () => clearTimeout(timer);
  },
});
