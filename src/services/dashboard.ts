import { apiRequest } from "./api";
import type { DashboardStats } from "@/types";

export function getDashboardStats(token: string) {
  return apiRequest<DashboardStats>("/dashboard/stats", { token });
}
