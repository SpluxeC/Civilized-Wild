import { session } from "./session.ts";
let dispatch: ReturnType<typeof session>;
self.onmessage = ({ data }) => {
  if (data.type === "new") dispatch = session(data.seed, data.start);
  self.postMessage(dispatch(data));
};
