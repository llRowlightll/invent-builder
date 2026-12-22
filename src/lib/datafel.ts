/**
 * När en sida senast byggdes med ett databasfel (2026-12-22).
 *
 * Laddarna fångar fel och visar sidan utan priser eller artiklar, vilket är
 * rätt för den besökaren. En sådan sida får däremot inte sparas och visas för
 * alla andra i en timme (server.ts, kantcache.ts). Tiden gäller hela
 * instansen: ett samtidigt fel på en annan sida hindrar högst en sparning.
 */
let senast = 0;

export function noteraDatafel(): void {
  senast = Date.now();
}

export function datafelSedan(tid: number): boolean {
  return senast >= tid;
}
