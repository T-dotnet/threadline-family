export const featureFlags = {
  threadChapters: import.meta.env.VITE_THREAD_CHAPTERS === "true",
} as const;

