import test from "node:test";
import assert from "node:assert/strict";
import { processDuePinterestPins } from "../src/application/social-oauth-service.mjs";

test("Pinterest scheduler returns an empty result when no Pins are due", async () => {
  let claimedQuery = "";
  const database = {
    begin: async callback => callback({
      unsafe: async query => {
        claimedQuery = query;
        return [];
      }
    })
  };
  const result = await processDuePinterestPins({
    env: {},
    databaseFactory: () => database
  });
  assert.deepEqual(result, { claimed: 0, results: [] });
  assert.match(claimedQuery, /status='pending'/);
  assert.match(claimedQuery, /scheduled_for<=now\(\)/);
  assert.match(claimedQuery, /SKIP LOCKED/);
});

test("Pinterest scheduler requires a database factory", async () => {
  await assert.rejects(
    processDuePinterestPins({ env: {} }),
    /databaseFactory requis/
  );
});
