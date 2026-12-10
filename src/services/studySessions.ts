import { apiRequest } from "./api";
import type {
  StudySession,
  StudySessionCreateInput,
  StudySessionUpdateInput,
} from "@/types";

export function listStudySessions(token: string) {
  return apiRequest<StudySession[]>("/study-sessions", { token });
}

export function createStudySession(token: string, data: StudySessionCreateInput) {
  return apiRequest<StudySession>("/study-sessions", {
    method: "POST",
    token,
    body: data,
  });
}

export function updateStudySession(
  token: string,
  sessionId: number,
  data: StudySessionUpdateInput,
) {
  return apiRequest<StudySession>(`/study-sessions/${sessionId}`, {
    method: "PUT",
    token,
    body: data,
  });
}

export function deleteStudySession(token: string, sessionId: number) {
  return apiRequest<void>(`/study-sessions/${sessionId}`, {
    method: "DELETE",
    token,
  });
}
