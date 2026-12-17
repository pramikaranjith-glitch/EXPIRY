export interface MemoryRecord {
  id: string;
  title: string;
  content: string;
  category: string;
  subject: string | null;
  predicate: string | null;
  value: string | null;
  source: string | null;
  source_reliability: number;
  created_at: string;
  last_verified_at: string | null;
  next_verification_at: string | null;
  expires_at: string | null;
  validity_score: number;
  confidence_score: number;
  revalidation_interval_days: number;
  status: string;
  hindsight_reference: string | null;
  version: number;
  superseded_by: string | null;
  sync_status: string;
}

export interface ExpiryEvaluation {
  validity_score: number;
  status: string;
  breakdown: {
    age_days: number;
    interval_days: number;
    source_reliability: number;
  };
  reason_codes: string[];
  explanation: string;
  recommended_action: string;
  next_verification_date: string;
}

export interface MemoryDetail extends MemoryRecord {
  expiry: ExpiryEvaluation;
}

export interface DecisionRecord {
  id: string;
  title: string;
  description: string | null;
  risk_score: number;
  status: string;
  created_at: string;
}

export interface DependencyRecord {
  id: string;
  source_memory_id: string;
  dependent_memory_or_decision_id: string;
  relationship_type: string;
  impact_severity: string;
  description: string | null;
}

export interface GraphNode {
  id: string;
  type: "memory" | "decision";
  label: string;
  status: string;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  relationship: string;
}

export interface GraphResponse {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface ImpactResponse {
  memory_id: string;
  affected: string[];
  paths: string[][];
  cycles_protected: boolean;
}

export interface EvidenceRecord {
  id: string;
  memory_id: string;
  content: string;
  source: string | null;
  reliability: number;
  observation_at: string;
  effective_at: string | null;
  evidence_type: string;
  contradiction_assessment: string;
  assessment_explanation: string | null;
  verification_status: string;
  replacement_memory_id?: string | null;
  hindsight_sync?: string;
  affected_decisions?: string[];
  duplicate?: boolean;
  message?: string;
}

export interface ValidationEventRecord {
  id: string;
  memory_id: string;
  previous_status: string | null;
  resulting_status: string;
  validation_outcome: string;
  reason: string | null;
  timestamp: string;
}

export interface LearningProfileRecord {
  category: string;
  successful_validations: number;
  failed_validations: number;
  contradiction_frequency: number;
  current_recommended_interval: number;
  previous_interval: number;
  learning_explanation: string | null;
  last_updated_at: string;
}

export interface LearningRecalculateResponse {
  category: string;
  previous_verification_interval: number;
  new_verification_interval: number;
  number_of_relevant_experiences_recalled: number;
  hindsight_status: string;
  learning_rationale: string;
  supporting_experience_excerpts: string[];
  before_and_after: { before: number; after: number };
  influenced_by_hindsight: boolean;
}

export interface UpcomingVerification {
  id: string;
  title: string;
  category?: string;
  status?: string;
  revalidation_interval_days?: number;
  next_verification: string | null;
}

export interface DashboardResponse {
  memory_count: number;
  status_distribution: Record<string, number>;
  category_distribution: Record<string, number>;
  decision_count: number;
  dependency_count?: number;
  evidence_count: number;
  recent_activity: ValidationEventRecord[];
  learning_profiles: number;
  upcoming_verifications: UpcomingVerification[];
}

export interface HealthResponse {
  status: "healthy" | "degraded";
  version: string;
  database: string;
  hindsight: {
    configured: boolean;
    reachable: boolean;
    error?: string;
  };
}

export interface SimulationMemory {
  memory_id: string;
  title: string;
  category?: string;
  projected: ExpiryEvaluation;
}

export interface SimulationDecision {
  id: string;
  title: string;
  status: string;
  current_status?: string;
  impacted_by?: string[];
}

export interface SimulationResponse {
  projected: boolean;
  database_mutated: boolean;
  future_date: string;
  counts: Record<string, number>;
  memories: SimulationMemory[];
  affected_decisions: SimulationDecision[];
}

export interface TrustedRecallItem {
  text: string;
  memory_id: string;
  status: string;
  validity_score?: number;
  preferred_replacement?: boolean;
  source_memory_id?: string;
  title?: string;
  content?: string;
  category?: string;
  source?: string | null;
  source_reliability?: number;
  last_verified_at?: string | null;
}

export interface ExcludedRecallItem {
  text: string;
  memory_id: string;
  status: string;
  calculated_status: string;
  reason: string;
  title?: string;
  category?: string;
  superseded_by?: string | null;
}

export interface UnmatchedRecallItem {
  text: string;
  reason: string;
}

export interface RecallResponse {
  status?: string;
  trusted_memories: TrustedRecallItem[];
  excluded_memories: ExcludedRecallItem[];
  unmatched_memories: UnmatchedRecallItem[];
}

export interface DemoSeedResponse {
  seeded: boolean;
  reason?: string;
  memory_ids: string[];
  dependencies_created?: number;
  backfilled_dependencies?: number;
  warning?: string;
}

export interface BandAgentPresence {
  handle: string;
  id?: string | null;
  name?: string | null;
  found: boolean;
  online: boolean;
}

export interface BandStatusResponse {
  configured: boolean;
  reachable: boolean;
  auth_mode: string;
  agents: BandAgentPresence[];
  error?: string;
}

export interface TomValidationReport {
  task_id?: string | null;
  verdict: string;
  confidence: number;
  contradicts_current_claim: boolean;
  recommended_action: string;
  rationale: string;
  raw_excerpt?: string | null;
  schema_validated: boolean;
}

export interface JerryImpactReport {
  task_id?: string | null;
  severity: string;
  affected_memory_ids: string[];
  affected_decision_ids: string[];
  invalid_or_unrecognized_ids: string[];
  impact_summary: string;
  recommended_mitigations: string[];
  raw_excerpt?: string | null;
  schema_validated: boolean;
}

export interface BandTimelineMessage {
  id: string;
  sender_id: string;
  sender_name: string;
  sender_type: string;
  content: string;
  inserted_at?: string | null;
}

export interface CollaborationRecord {
  task_id: string;
  memory_id: string;
  evidence_id?: string | null;
  band_room_id?: string | null;
  band_room_url?: string | null;
  status: "pending" | "running" | "completed" | "failed" | "timed_out" | string;
  tom_handle: string;
  jerry_handle: string;
  outbound_message_id?: string | null;
  tom_message_id?: string | null;
  jerry_message_id?: string | null;
  tom_report?: TomValidationReport | null;
  jerry_report?: JerryImpactReport | null;
  timeline: BandTimelineMessage[];
  hindsight_sync_status: string;
  error_detail?: string | null;
  duration_ms?: number | null;
  created_at: string;
  started_at?: string | null;
  completed_at?: string | null;
  duplicate?: boolean;
}
