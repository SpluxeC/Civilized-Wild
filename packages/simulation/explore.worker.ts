import { explore } from "./world.ts";
let session: ReturnType<typeof explore> | undefined;
self.onmessage = ({ data }) => {
  if (data.type === "new") {
    session = explore(data.seed, data.start);
    self.postMessage(session.frame());
  }
  if (data.type === "step" && session)
    self.postMessage(session.step(data.next, data.revision));
};
