export type Speaker = 'prospect' | 'rep';

export interface WsOutgoingEvent {
    event_type: 'turn_saved' | 'rebuttal_pending' | 'rebuttal' | 'error';
    speaker?: Speaker | null;
    transcript?: string | null;
    rebuttal?: RebuttalPayload | null;
    message?: string | null;
}

export interface RebuttalPayload {
    intent: string;
    primary_rebuttal: string;
    follow_up_question: string;
    coaching_tip: string;
}

export interface TurnItem {
    id: string;
    speaker: Speaker;
    text: string;
    timestamp: string;
}

export interface ScorecardResult {
    overall_score: number;
    discovery_score: number;
    objection_score: number;
    control_score: number;
    weaknesses: string[];
    best_rewrite: string;
    summary: string;
}

export interface SessionSummary {
    id: string;
    playbook_id: string | null;
    rep_name: string;
    prospect_label: string;
    status: string;
    started_at: string;
    ended_at: string | null;
    overall_score: number | null;
}

export interface SessionDetailResponse {
    session: SessionSummary;
    turns: Array<{
        id: number;
        speaker: Speaker;
        transcript: string;
        detected_intent: string | null;
        rebuttal_json: RebuttalPayload | null;
        created_at: string;
    }>;
    scorecard: ScorecardResult | null;
}
