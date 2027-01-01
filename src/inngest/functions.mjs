import { inngest } from "./client.mjs";
import { getDatabase } from "../infrastructure/database.mjs";
import { processNextMissionRun } from "../application/mission-worker-service.mjs";
import { randomUUID } from "node:crypto";

export const executeMission = inngest.createFunction(
  {
    id: "execute-commanded-mission",
    name: "Execute commanded mission",
    // The worker already handles provider failures and idempotency. Avoid
    // automatic retries around potentially billable inference requests.
    retries: 0,
    concurrency: { limit: 1 },
    triggers: { event: "chapeau/mission.routed" }
  },
  async ({ event, step }) => {
    return step.run("claim-and-execute-mission", async () => {
      const database = getDatabase();
      return processNextMissionRun({
        database,
        env: process.env,
        workerId: "inngest:" + randomUUID(),
        missionId: event.data?.missionId ?? null
      });
    });
  }
);

export const inngestFunctions = [executeMission];
