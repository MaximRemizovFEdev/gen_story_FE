import type { NormalizedBookViewer } from "../../../types/ApiService";

export const book: NormalizedBookViewer = {
  storyId: "story-1",
  title: "Read me",
  cover: { imageUrl: "/api/stories/story-1/cover" },
  scenes: [
    {
      sceneId: "10",
      imageUrl: "/api/stories/story-1/scenes/10/image",
      text: "First scene text",
    },
    {
      sceneId: "2",
      imageUrl: "/api/stories/story-1/scenes/2/image",
      text: "<script>alert(1)</script>",
    },
  ],
};

export const deferred = <T = any>() => {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((promiseResolve, promiseReject) => {
    resolve = promiseResolve;
    reject = promiseReject;
  });
  return { promise, resolve, reject };
};
