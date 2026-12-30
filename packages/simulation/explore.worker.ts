import { session } from "./session.ts";
let dispatch: ReturnType<typeof session>;
self.onmessage = ({ data }) => {
  if (data.type === "new")
    dispatch = session(data.seed, data.start, data.restore);
  self.postMessage(dispatch(data));
};
