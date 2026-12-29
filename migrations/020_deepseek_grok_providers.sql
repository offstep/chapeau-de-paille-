BEGIN;

INSERT INTO integration_providers (id,name,category,auth_type,status,description)
VALUES
  ('deepseek','DeepSeek','ai','api_key','available','Modèles et API DeepSeek.'),
  ('xai','Grok (xAI)','ai','api_key','available','Modèles Grok et API xAI.')
ON CONFLICT (id) DO NOTHING;

INSERT INTO integration_tools (provider_id,tool_key,name,description,enabled,input_schema)
VALUES
  ('deepseek','generate_text','Générer du texte','Générer une réponse avec un modèle DeepSeek.',true,'{"type":"object","required":["model","prompt"],"properties":{"model":{"type":"string","maxLength":100},"prompt":{"type":"string","maxLength":16000},"maxOutputTokens":{"type":"integer","minimum":1,"maximum":2048}}}'::jsonb),
  ('xai','generate_text','Générer du texte','Générer une réponse avec un modèle Grok (xAI).',true,'{"type":"object","required":["model","prompt"],"properties":{"model":{"type":"string","maxLength":100},"prompt":{"type":"string","maxLength":16000},"maxOutputTokens":{"type":"integer","minimum":1,"maximum":2048}}}'::jsonb)
ON CONFLICT (provider_id,tool_key) DO NOTHING;

COMMIT;
