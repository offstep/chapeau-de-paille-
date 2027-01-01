import test from "node:test";
import assert from "node:assert/strict";
import { validateIntegrationToolInput } from "../src/integrations/tool-runtime.mjs";

test("only the built-in tool for a provider can be executed", () => {
  assert.deepEqual(validateIntegrationToolInput("apinex","generate_text",{model:"x",prompt:"hello"}),{model:"x",prompt:"hello"});
  assert.deepEqual(validateIntegrationToolInput("tavily","web_search",{query:"hello"}),{query:"hello"});
  assert.deepEqual(validateIntegrationToolInput("firecrawl","scrape_url",{url:"https://example.com"}),{url:"https://example.com"});
  assert.throws(()=>validateIntegrationToolInput("openai","generate_text",{model:"x",prompt:"hello"}),/non autorisé/);
  assert.throws(()=>validateIntegrationToolInput("anthropic","generate_text",{model:"x",prompt:"hello"}),/non autorisé/);
  assert.throws(()=>validateIntegrationToolInput("openai","web_search",{query:"hello"}),/non autorisé/);
  assert.throws(()=>validateIntegrationToolInput("unknown","custom",{url:"https://example.com"}),/non autorisé/);
  assert.throws(()=>validateIntegrationToolInput("custom-123e4567-e89b-12d3-a456-426614174000","generate_text",{model:"model-v1",prompt:"hello"}),/non autorisé/);
});

test("tool input must be a JSON object", () => {
  assert.throws(()=>validateIntegrationToolInput("apinex","generate_text",[]),/objet input/);
  assert.throws(()=>validateIntegrationToolInput("apinex","generate_text",null),/objet input/);
});
