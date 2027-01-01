import { serve } from "inngest/node";
import { inngest } from "./client.mjs";
import { inngestFunctions } from "./functions.mjs";

export const inngestHandler = serve({
  client: inngest,
  functions: inngestFunctions
});
