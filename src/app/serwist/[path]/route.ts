import { spawnSync } from "node:child_process";
import { createSerwistRoute } from "@serwist/turbopack";
import nextConfig from "../../../../next.config.base";

const gitResult = spawnSync("git", ["rev-parse", "HEAD"], { encoding: "utf-8" });
const gitHash = gitResult.status === 0 ? gitResult.stdout.trim() : "";
const revision = gitHash || crypto.randomUUID();

export const { dynamic, dynamicParams, revalidate, generateStaticParams, GET } =
  createSerwistRoute({
    additionalPrecacheEntries: [{ url: "/~offline", revision }],
    swSrc: "src/app/sw.ts",
    nextConfig,
    useNativeEsbuild: true,
  });
