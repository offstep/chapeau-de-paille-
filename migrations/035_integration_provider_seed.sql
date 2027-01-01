BEGIN;

-- Additive provider seed migration. Existing migrations are immutable: do not
-- edit 006/008 after deployment to add provider catalogue rows.
INSERT INTO integration_providers (id,name,category,auth_type,status,description)
VALUES
  ('apinex','APInex','ai','api_key','available','Passerelle unique des modèles IA via APInex.'),
  ('openai','OpenAI','ai','api_key','available','Modèles et API OpenAI.'),
  ('anthropic','Anthropic','ai','api_key','available','Modèles Claude et API Anthropic.'),
  ('google-gemini','Google Gemini','ai','api_key','available','Modèles Gemini et API Google.'),
  ('mistral','Mistral AI','ai','api_key','available','Modèles et API Mistral.'),
  ('tavily','Tavily','search','api_key','available','Recherche web via Tavily.'),
  ('brave-search','Brave Search','search','api_key','available','Recherche web via Brave Search.'),
  ('firecrawl','Firecrawl','web','api_key','available','Extraction de contenu web via Firecrawl.'),
  ('deepseek','DeepSeek','ai','api_key','available','Modèles et API DeepSeek.'),
  ('xai','Grok (xAI)','ai','api_key','available','Modèles Grok et API xAI.')
ON CONFLICT (id) DO NOTHING;

COMMIT;

INSERT INTO integration_tools (provider_id,tool_key,name,description,enabled,input_schema)
VALUES
  ('apinex','generate_text','Générer du texte','Générer une réponse avec un modèle APInex.',true,
   '{"type":"object","required":["model","prompt"],"properties":{"model":{"type":"string","maxLength":200},"prompt":{"type":"string","maxLength":16000},"maxOutputTokens":{"type":"integer","minimum":1,"maximum":8192}}}'::jsonb)
ON CONFLICT (provider_id,tool_key) DO NOTHING;

