ALTER TABLE tutor.chat_sessions ADD COLUMN IF NOT EXISTS story_mode BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE tutor.chat_messages ADD COLUMN IF NOT EXISTS pivoted BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE tutor.chat_messages ADD COLUMN IF NOT EXISTS risk_warning TEXT;
ALTER TABLE tutor.chat_messages ADD COLUMN IF NOT EXISTS image_data_url TEXT;

CREATE TABLE IF NOT EXISTS tutor.faq_cache_entries (
    id BIGSERIAL PRIMARY KEY,
    school_id BIGINT NOT NULL,
    classroom_id BIGINT NOT NULL,
    normalized_question VARCHAR(512) NOT NULL,
    sample_question TEXT NOT NULL,
    cached_reply TEXT NOT NULL,
    follow_up_prompts_json TEXT,
    weak_topic VARCHAR(200),
    hit_count INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_faq_cache UNIQUE (school_id, classroom_id, normalized_question)
);
CREATE INDEX IF NOT EXISTS idx_faq_cache_scope ON tutor.faq_cache_entries(school_id, classroom_id);

CREATE TABLE IF NOT EXISTS tutor.student_activities (
    id BIGSERIAL PRIMARY KEY,
    school_id BIGINT NOT NULL,
    classroom_id BIGINT NOT NULL,
    student_id BIGINT NOT NULL,
    student_username VARCHAR(120) NOT NULL,
    student_name VARCHAR(200) NOT NULL,
    active_seconds BIGINT NOT NULL DEFAULT 0,
    paste_count INTEGER NOT NULL DEFAULT 0,
    edit_count INTEGER NOT NULL DEFAULT 0,
    delete_count INTEGER NOT NULL DEFAULT 0,
    tab_switch_count INTEGER NOT NULL DEFAULT 0,
    hint_request_count INTEGER NOT NULL DEFAULT 0,
    cheat_alert_count INTEGER NOT NULL DEFAULT 0,
    self_solved_count INTEGER NOT NULL DEFAULT 0,
    progress_by_topic_json TEXT,
    last_active_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_student_activity UNIQUE (school_id, classroom_id, student_id)
);
CREATE INDEX IF NOT EXISTS idx_student_activity_classroom ON tutor.student_activities(school_id, classroom_id);
