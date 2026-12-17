import type {
  BandStatusResponse,
  CollaborationRecord,
  DashboardResponse,
  DecisionRecord,
  DemoSeedResponse,
  DependencyRecord,
  EvidenceRecord,
  GraphResponse,
  HealthResponse,
  ImpactResponse,
  LearningProfileRecord,
  LearningRecalculateResponse,
  MemoryDetail,
  MemoryRecord,
  RecallResponse,
  SimulationResponse,
  ValidationEventRecord,
} from "./types";

export const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
  });
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      detail = body.detail || detail;
    } catch {
      // ignore non-JSON body
    }
    throw new Error(detail);
  }
  return res.json();
}

export const expiryApi = {
  health: () => api<HealthResponse>("/api/health"),
  dashboard: () => api<DashboardResponse>("/api/dashboard"),
  memories: (limit = 200) => api<{ items: MemoryRecord[]; count: number }>(`/api/memories?limit=${limit}`),
  memoryDetail: (id: string) => api<MemoryDetail>(`/api/memories/${id}`),
  createMemory: (payload: Record<string, unknown>) =>
    api<MemoryRecord>("/api/memories", { method: "POST", body: JSON.stringify(payload) }),
  patchMemory: (id: string, payload: Record<string, unknown>) =>
    api<MemoryRecord>(`/api/memories/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  validateMemory: (id: string, outcome: "success" | "failure", reason = "") =>
    api<{ memory: MemoryRecord; validation?: { previous_status: string; resulting_status: string }; duplicate?: boolean }>(
      `/api/memories/${id}/validate?outcome=${encodeURIComponent(outcome)}&reason=${encodeURIComponent(reason)}`,
      { method: "POST" }
    ),
  syncMemory: (id: string) => api<{ sync_status: string }>(`/api/memories/${id}/sync`, { method: "POST" }),
  recall: (query: string, limit = 20) =>
    api<RecallResponse>("/api/memories/recall", { method: "POST", body: JSON.stringify({ query, limit }) }),

  evidenceList: (memoryId?: string) =>
    api<{ items: EvidenceRecord[] }>(memoryId ? `/api/evidence?memory_id=${encodeURIComponent(memoryId)}` : "/api/evidence"),
  submitEvidence: (payload: Record<string, unknown>) =>
    api<EvidenceRecord>("/api/evidence", { method: "POST", body: JSON.stringify(payload) }),

  decisions: () => api<{ items: DecisionRecord[] }>("/api/decisions"),
  createDecision: (payload: { title: string; description?: string }) =>
    api<DecisionRecord>("/api/decisions", { method: "POST", body: JSON.stringify(payload) }),

  dependencies: () => api<{ items: DependencyRecord[] }>("/api/dependencies"),
  createDependency: (payload: {
    source_memory_id: string;
    dependent_memory_or_decision_id: string;
    relationship_type: string;
    impact_severity: string;
    description?: string;
  }) => api<DependencyRecord>("/api/dependencies", { method: "POST", body: JSON.stringify(payload) }),
  deleteDependency: (id: string) => api<{ deleted: string }>(`/api/dependencies/${id}`, { method: "DELETE" }),
  graph: () => api<GraphResponse>("/api/dependencies/graph"),
  impact: (memoryId: string) => api<ImpactResponse>(`/api/dependencies/impact/${memoryId}`),

  learningProfiles: () => api<{ items: LearningProfileRecord[] }>("/api/learning/profiles"),
  learningHistory: () => api<{ items: ValidationEventRecord[] }>("/api/learning/history"),
  recalculateLearning: (category: string) =>
    api<LearningRecalculateResponse>("/api/learning/recalculate", {
      method: "POST",
      body: JSON.stringify({ category }),
    }),

  simulate: (futureDateIso: string) =>
    api<SimulationResponse>("/api/simulation", {
      method: "POST",
      body: JSON.stringify({ future_date: futureDateIso }),
    }),

  seedDemo: () => api<DemoSeedResponse>("/api/demo/seed", { method: "POST" }),
  backfillDemo: () => api<{ backfilled_dependencies: number }>("/api/demo/backfill", { method: "POST" }),
  preparePaymentV2Scenario: () =>
    api<{ created: boolean; memory_id: string; title: string; dependencies_linked: number }>(
      "/api/demo/payment-v2-scenario",
      { method: "POST" }
    ),

  bandStatus: () => api<BandStatusResponse>("/api/collaboration/status"),
  collaborations: (memoryId?: string) =>
    api<{ items: CollaborationRecord[] }>(
      memoryId ? `/api/collaboration?memory_id=${encodeURIComponent(memoryId)}` : "/api/collaboration"
    ),
  collaborationTask: (taskId: string) => api<CollaborationRecord>(`/api/collaboration/${taskId}`),
  runCollaboration: (payload: {
    memory_id: string;
    evidence_id?: string | null;
    evidence_content?: string | null;
    force?: boolean;
  }) => api<CollaborationRecord>("/api/collaboration/run", { method: "POST", body: JSON.stringify(payload) }),
  retryCollaboration: (taskId: string) =>
    api<CollaborationRecord>(`/api/collaboration/${taskId}/retry`, { method: "POST" }),
};
