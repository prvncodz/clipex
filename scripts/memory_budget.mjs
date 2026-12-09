import os from "node:os";
import { pathToFileURL } from "node:url";

const MiB = 1024 ** 2;

export function memoryBudget() {
  const availableMiB = Math.floor((process.availableMemory?.() ?? os.freemem()) / MiB);
  const limitMiB = Number(process.env.SHORTS_MEMORY_MB);
  const budgetMiB = limitMiB > 0 ? Math.min(availableMiB, limitMiB) : availableMiB;

  const profile = [
    { minimumMiB: 8192, threads: 4, chunkSeconds: 30, cacheMiB: 256 },
    { minimumMiB: 4096, threads: 3, chunkSeconds: 15, cacheMiB: 128 },
    { minimumMiB: 2048, threads: 2, chunkSeconds: 10, cacheMiB: 96 },
    { minimumMiB: 0, threads: 1, chunkSeconds: 5, cacheMiB: 64 },
  ].find(({ minimumMiB }) => budgetMiB >= minimumMiB);

  return {
    availableMiB,
    budgetMiB,
    threads: Math.min(profile.threads, os.availableParallelism?.() ?? os.cpus().length),
    chunkSeconds: profile.chunkSeconds,
    cacheMiB: profile.cacheMiB,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(memoryBudget().threads);
}
