export interface SensorMetrics {
  temperature: number;
  vibration_x: number;
  vibration_y: number;
  vibration_z: number;
  current: number;
  rpm: number;
}

export interface InjectedFault {
  injected: boolean;
  type: 'spike' | 'drift' | 'jam' | 'flatline' | 'critical';
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
}

export interface FeatureExtractionItem {
  name: string;
  sensor: string;
  unit: string;
  raw: number;
  mean: number;
  std: number;
  zScore: number;
  status: 'NOMINAL' | 'WARNING' | 'CRITICAL';
}

export interface AIDiagnostics {
  isAnomaly: boolean;
  severity: 'NORMAL' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  faultType?: string | null;
  rootCause: string;
  latencyMs: number;
  features?: FeatureExtractionItem[];
  details?: Record<string, number>;
}

export interface SensorPacket {
  deviceId: string;
  timestamp: number;
  metrics: SensorMetrics;
  fault?: InjectedFault | null;
  aiOnline?: boolean;
  anomalyScore?: number;
  aiDiagnostics?: AIDiagnostics;
}

export interface MotorDevice {
  id: string;
  name: string;
  type: string;
  location: string;
  ratedPower?: number;
  ratedRpm?: number;
  status: 'ACTIVE' | 'MAINTENANCE' | 'OFFLINE' | 'FAULT';
}

export interface AlertRecord {
  id: string;
  deviceId: string;
  modelName: string;
  anomalyScore: number;
  severity: string;
  faultType?: string | null;
  message: string;
  acknowledged: boolean;
  resolvedAt?: string | null;
  createdAt: string;
}

export interface SecurityEventRecord {
  id: string;
  ip: string;
  method: string;
  endpoint: string;
  userAgent?: string | null;
  payload?: string | null;
  riskScore: number;
  threat: string;
  blocked: boolean;
  createdAt: string;
}

export interface ModelArtifactStat {
  filename: string;
  size_kb: number;
  format: string;
  role: string;
}

export interface ScalerFeatureStat {
  name: string;
  mean: number;
  std: number;
}

export interface FeatureSplitStat {
  feature: string;
  count: number;
  pct: number;
}

export interface SampleRootSplit {
  tree_idx: number;
  feature: string;
  z_threshold: number;
}

export interface LstmLayerStat {
  name: string;
  shape: number[];
  params: number;
  min: number;
  max: number;
  mean: number;
  std: number;
  l2_norm: number;
}

export interface WeightHistBin {
  bin_label: string;
  bin_start: number;
  bin_end: number;
  count: number;
}

export interface CwruModelMetrics {
  accuracy: number;
  precision: number;
  recall: number;
  f1: number;
  fpr: number;
  tp: number;
  fp: number;
  tn: number;
  fn: number;
}

export interface PerFaultBenchmarkRow {
  fault_name: string;
  source: string;
  n_fault: number;
  if_f1: number;
  lstm_f1: number;
  ens_precision: number;
  ens_recall: number;
  ens_f1: number;
  mean_score: number;
  delay_steps: string;
  delay_sec: string;
}

export interface BenchmarkSummary {
  generated_on: string;
  cwru_samples: number;
  cwru_normal_samples: number;
  iso_threshold: number;
  lstm_threshold: number;
  cwru: {
    isolation_forest: CwruModelMetrics;
    lstm_autoencoder: CwruModelMetrics;
    dual_tier_ensemble: CwruModelMetrics;
  };
  latency_ms: {
    if_mean: number;
    if_p95: number;
    lstm_mean: number;
    lstm_p95: number;
    ens_mean: number;
    ens_p95: number;
  };
  per_fault: PerFaultBenchmarkRow[];
}

export interface ModelInfoResponse {
  aiOnline?: boolean;
  dataset: string;
  artifacts: ModelArtifactStat[];
  scaler: {
    n_samples_seen: number;
    features: ScalerFeatureStat[];
  };
  isolation_forest: {
    n_estimators: number;
    max_samples: number;
    contamination: number;
    offset: number;
    total_nodes: number;
    internal_splits: number;
    depth_min: number;
    depth_mean: number;
    depth_max: number;
    feature_splits: FeatureSplitStat[];
    sample_root_splits: SampleRootSplit[];
  };
  lstm_autoencoder: {
    seq_len: number;
    n_features: number;
    embedding_dim: number;
    total_params: number;
    saved_threshold: number;
    effective_threshold: number;
    weight_summary: {
      min: number;
      max: number;
      mean: number;
      std: number;
    };
    layers: LstmLayerStat[];
    weight_histogram: WeightHistBin[];
    output_weight_matrix: {
      rows: string[];
      cols: string[];
      values: number[][];
    };
  };
  benchmark: BenchmarkSummary | null;
}
