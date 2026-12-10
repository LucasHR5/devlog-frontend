export interface User {
    id: number;
    name: string;
    email: string;
}

export interface TokenResponse {
    access_token: string;
    token_type: string;
}

export interface TopTechnology {
    technology: string;
    minutes: number;
}

export interface DashboardStats {
    total_sessions: number;
    total_minutes: number;
    total_hours: number;
    top_technologies: TopTechnology[];
}

export interface StudySession {
    id: number;
    title: string;
    description: string | null;
    technology: string;
    duration: number;
    created_at: string;
}

export interface StudySessionCreateInput {
    title: string;
    description?: string | null;
    technology: string;
    duration: number;
}

export interface StudySessionUpdateInput {
    title?: string;
    description?: string | null;
    technology?: string;
    duration?: number;
}
