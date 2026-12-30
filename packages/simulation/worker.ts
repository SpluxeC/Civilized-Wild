import { apply, checkpoint, demo, restore } from "./kernel.ts";
let state = demo();
let queue = Promise.resolve();
self.onmessage = ({ data }) => {
  queue = queue.then(async () => {
    try {
      if (data.type === "save")
        return self.postMessage({ save: await checkpoint(state), state });
      if (data.type === "reset") {
        const next = demo();
        next.revision = state.revision + 1;
        state = next;
      } else if (data.type === "load") {
        const next = await restore(data.save);
        if (next.worldId !== state.worldId) throw Error("Foreign checkpoint");
        next.revision = Math.max(next.revision, state.revision) + 1;
        if (!Number.isSafeInteger(next.revision))
          throw Error("Invalid revision");
        state = next;
      } else if (data.type !== "read") {
        const result = apply(state, data);
        state = result.state;
        return self.postMessage(result);
      }
      self.postMessage({ state });
    } catch {
      self.postMessage({
        state,
        error: "Request rejected. Your workbench is unchanged.",
      });
    }
  });
};
