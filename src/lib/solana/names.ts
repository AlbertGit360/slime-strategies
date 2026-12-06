import { MAX_NAME } from "./config";

export const cleanName = (s: string) =>
  s
    .replace(/[^\p{L}\p{N} _.\-!?#]/gu, "")
    .trim()
    .slice(0, MAX_NAME);
