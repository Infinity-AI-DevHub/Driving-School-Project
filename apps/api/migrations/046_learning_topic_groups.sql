-- Associate the original, independently authored translations imported by 032.
-- The legacy number is unique within each content kind and language, not across kinds.
-- Authored entries start at 1000; never infer a relationship from titles or newly authored IDs.
INSERT INTO learning_translation_links (source_id,target_id,medium)
SELECT topic_roots.source_id, target.id, target.medium
FROM (
  SELECT kind, JSON_UNQUOTE(JSON_EXTRACT(content,'$.legacyNumber')) AS legacy_number, MIN(id) AS source_id
  FROM learning_catalog
  WHERE id < 1000 AND kind IN ('theory','exam') AND JSON_EXTRACT(content,'$.legacyNumber') IS NOT NULL
  GROUP BY kind, JSON_UNQUOTE(JSON_EXTRACT(content,'$.legacyNumber'))
) AS topic_roots
JOIN learning_catalog target ON target.kind=topic_roots.kind
  AND JSON_UNQUOTE(JSON_EXTRACT(target.content,'$.legacyNumber'))=topic_roots.legacy_number
  AND target.id < 1000 AND target.id<>topic_roots.source_id
JOIN learning_catalog source ON source.id=topic_roots.source_id AND source.medium<>target.medium
LEFT JOIN learning_translation_links existing_medium ON existing_medium.source_id=topic_roots.source_id AND existing_medium.medium=target.medium
LEFT JOIN learning_translation_links existing_target ON existing_target.target_id=target.id
LEFT JOIN learning_translation_links root_is_target ON root_is_target.target_id=topic_roots.source_id
LEFT JOIN learning_translation_links target_is_root ON target_is_root.source_id=target.id
WHERE existing_medium.source_id IS NULL AND existing_target.target_id IS NULL
  AND root_is_target.target_id IS NULL AND target_is_root.source_id IS NULL;
