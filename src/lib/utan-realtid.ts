/**
 * Står i stället för @supabase/realtime-js (aliaset i vite.config.ts).
 *
 * supabase-js startar alltid en realtidsklient, men ingen sida lyssnar på
 * databasen. Delen var 17 av huvudskriptets 304 kB för varje besökare (mätt
 * 2027-01-01). Här finns bara det supabase-js självt anropar;
 * tests/utan-realtid.test.ts faller om en ny version behöver mer.
 *
 * Behövs realtid en dag: ta bort aliaset och den här filen.
 */
export class RealtimeClient {
  setAuth(): Promise<void> {
    return Promise.resolve();
  }
  getChannels(): never[] {
    return [];
  }
  removeChannel(): Promise<"ok"> {
    return Promise.resolve("ok");
  }
  removeAllChannels(): Promise<"ok"[]> {
    return Promise.resolve([]);
  }
  channel(): never {
    throw new Error("Realtid är bortkopplad, se src/lib/utan-realtid.ts");
  }
}
