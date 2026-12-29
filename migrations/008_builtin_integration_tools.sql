-- 008: built-in agent tools for the seven API-key providers.
-- Seed providers here so a fresh database can apply migrations in lexical order.
-- Tools are enabled in the catalog, but remain unusable until a President/Admin
-- explicitly grants the tool and provider to an active agent.
INSERT INTO integration_providers (id,name,category,auth_type,status,description)
VALUES
  ('openai','OpenAI','ai','api_key','available','Modèles et API OpenAI.'),
  ('anthropic','Anthropic','ai','api_key','available','Modèles Claude et API Anthropic.'),
  ('google-gemini','Google Gemini','ai','api_key','available','Modèles Gemini et API Google.'),
  ('mistral','Mistral AI','ai','api_key','available','Modèles et API Mistral.'),
  ('tavily','Tavily','search','api_key','available','Recherche web via Tavily.'),
  ('brave-search','Brave Search','search','api_key','available','Recherche web via Brave Search.'),
  ('firecrawl','Firecrawl','web','api_key','available','Extraction de contenu web via Firecrawl.')
ON CONFLICT (id) DO NOTHING;

INSERT INTO integration_tools (provider_id,tool_key,name,description,enabled,input_schema)
VALUES
('openai','generate_text','Générer du texte','Générer une réponse avec un modèle OpenAI.',true,'{"type":"object","required":["model","prompt"],"properties":{"model":{"type":"string","maxLength":100},"prompt":{"type":"string","maxLength":16000},"maxOutputTokens":{"type":"integer","minimum":1,"maximum":2048}}}'::jsonb),
('anthropic','generate_text','Générer du texte','Générer une réponse avec un modèle Anthropic.',true,'{"type":"object","required":["model","prompt"],"properties":{"model":{"type":"string","maxLength":100},"prompt":{"type":"string","maxLength":16000},"maxOutputTokens":{"type":"integer","minimum":1,"maximum":2048}}}'::jsonb),
('google-gemini','generate_text','Générer du texte','Générer une réponse avec un modèle Google Gemini.',true,'{"type":"object","required":["model","prompt"],"properties":{"model":{"type":"string","maxLength":100},"prompt":{"type":"string","maxLength":16000},"maxOutputTokens":{"type":"integer","minimum":1,"maximum":2048}}}'::jsonb),
('mistral','generate_text','Générer du texte','Générer une réponse avec un modèle Mistral.',true,'{"type":"object","required":["model","prompt"],"properties":{"model":{"type":"string","maxLength":100},"prompt":{"type":"string","maxLength":16000},"maxOutputTokens":{"type":"integer","minimum":1,"maximum":2048}}}'::jsonb),
('tavily','web_search','Recherche web','Rechercher des pages web avec Tavily.',true,'{"type":"object","required":["query"],"properties":{"query":{"type":"string","maxLength":500},"maxResults":{"type":"integer","minimum":1,"maximum":5}}}'::jsonb),
('brave-search','web_search','Recherche web','Rechercher des pages web avec Brave Search.',true,'{"type":"object","required":["query"],"properties":{"query":{"type":"string","maxLength":500},"maxResults":{"type":"integer","minimum":1,"maximum":5}}}'::jsonb),
('firecrawl','scrape_url','Extraire une page web','Extraire le contenu Markdown d’une URL HTTPS publique.',true,'{"type":"object","required":["url"],"properties":{"url":{"type":"string","format":"uri","maxLength":2000}}}'::jsonb)
ON CONFLICT (provider_id,tool_key) DO NOTHING;
