ALTER TABLE learning.ai_personas ADD COLUMN IF NOT EXISTS avatar_key VARCHAR(64) NOT NULL DEFAULT 'calm';
ALTER TABLE learning.course_materials ADD COLUMN IF NOT EXISTS extraction_method VARCHAR(32) NOT NULL DEFAULT 'TEXT';
