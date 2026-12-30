import {
  decode,
  encode,
  type Checkpoint,
} from "../../packages/simulation/checkpoint.ts";
type Row = {
  key: string;
  sequence: number;
  latest: string;
  previous?: string;
  when: number;
  name: string;
};
export type Load = {
  key: string;
  sequence: number;
  data: Checkpoint;
  verified?: string;
  recovered?: boolean;
};
export const fork = (data: Checkpoint): Load => ({
  data,
  key: crypto.randomUUID(),
  sequence: 0,
});
async function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("civilized-wild-valley", 1);
    req.onupgradeneeded = () =>
      req.result.createObjectStore("worlds", { keyPath: "key" });
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(Error("Close other game tabs"));
    req.onsuccess = () => resolve(req.result);
  });
}
export async function list() {
  const db = await open();
  try {
    return await new Promise<Row[]>((resolve, reject) => {
      const r = db.transaction("worlds").objectStore("worlds").getAll();
      r.onerror = () => reject(r.error);
      r.onsuccess = () => resolve(r.result.sort((a, b) => b.when - a.when));
    });
  } finally {
    db.close();
  }
}
export async function load(key: string): Promise<Load> {
  const row = (await list()).find((v) => v.key === key);
  if (row)
    for (const raw of [row.latest, row.previous]) {
      if (!raw) continue;
      try {
        return {
          data: await decode(raw),
          key,
          sequence: row.sequence,
          verified: raw,
          recovered: raw !== row.latest,
        };
      } catch {}
    }
  throw Error("No readable checkpoint. Import a backup.");
}
// Compare and replace inside one read/write transaction. Keep the last verified generation.
export async function persist(active: Load, data: Checkpoint) {
  const latest = await encode(data);
  await decode(latest);
  const db = await open();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("worlds", "readwrite"),
        store = tx.objectStore("worlds");
      const read = store.get(active.key);
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? Error("Save interrupted"));
      read.onsuccess = () => {
        if ((read.result?.sequence ?? 0) !== active.sequence) {
          reject(
            Error(
              "Another tab saved this world. Export a copy before leaving.",
            ),
          );
          tx.abort();
          return;
        }
        try {
          store.put({
            key: active.key,
            sequence: active.sequence + 1,
            latest,
            previous: active.verified,
            when: data.saved,
            name:
              data.founder +
              " · " +
              data.camp.seed +
              " · Day " +
              (1 + Math.floor(data.camp.minute / 1440)),
          } satisfies Row);
        } catch (error) {
          reject(error);
          tx.abort();
        }
      };
    });
    active.sequence++;
    active.verified = latest;
    active.data = data;
    active.recovered = false;
  } finally {
    db.close();
  }
}
export async function download(data: Checkpoint) {
  const url = URL.createObjectURL(
    new Blob([await encode(data)], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.download =
    "Civilized-Wild-" + data.camp.seed + "-" + data.saved + ".json";
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
