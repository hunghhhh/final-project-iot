import React, { useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { RefreshCw, WifiOff, HardDrive, GitBranch, Layers, CheckCircle2 } from 'lucide-react';
import type { ModelInfoResponse } from '../types/iot';

interface ModelWeightsPanelProps {
  isAiOffline: boolean;
}

const SHORT_FEATURE: Record<string, string> = {
  temperature: 'Temp (°C)',
  vibration_x: 'Vib X',
  vibration_y: 'Vib Y',
  vibration_z: 'Vib Z',
  current: 'Current (A)',
  rpm: 'RPM',
};

function heatCellStyle(val: number, maxAbs: number): React.CSSProperties {
  const norm = Math.min(1, Math.abs(val) / Math.max(maxAbs, 0.01));
  if (val >= 0) {
    return {
      backgroundColor: `rgba(244, 63, 94, ${(0.08 + norm * 0.62).toFixed(2)})`,
      color: norm > 0.45 ? '#fff1f2' : '#fecdd3',
    };
  }
  return {
    backgroundColor: `rgba(56, 189, 248, ${(0.08 + norm * 0.62).toFixed(2)})`,
    color: norm > 0.45 ? '#f0f9ff' : '#bae6fd',
  };
}

export const ModelWeightsPanel: React.FC<ModelWeightsPanelProps> = ({ isAiOffline }) => {
  const [data, setData] = useState<ModelInfoResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchModelInfo = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('http://localhost:3001/api/ai/model-info');
      if (res.ok) {
        const json = (await res.json()) as ModelInfoResponse;
        setData(json);
      } else {
        setData(null);
        setErrorMsg('AI Inference Engine (:8000) is offline. Start ai-engine to inspect weights.');
      }
    } catch {
      setData(null);
      setErrorMsg('Unable to reach Backend Gateway (:3001/api/ai/model-info).');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchModelInfo();
  }, [isAiOffline]);

  if ((isAiOffline || errorMsg) && !data) {
    return (
      <div className="py-10 px-4 text-center flex flex-col items-center gap-3">
        <div className="inline-flex items-center gap-2 text-rose-300 font-semibold text-xs bg-rose-950/70 border border-rose-500/60 rounded-xl px-4 py-3">
          <WifiOff className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{errorMsg || 'AI Inference Engine Offline (:8000) — Model parameters unavailable.'}</span>
        </div>
        <button
          type="button"
          onClick={fetchModelInfo}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-300 hover:text-cyan-200 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Retry Fetch
        </button>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="py-10 text-center text-xs text-slate-400">
        Loading trained model weights and benchmark summary...
      </div>
    );
  }

  const { artifacts, scaler, isolation_forest: iso, lstm_autoencoder: lstm, benchmark } = data;
  const maxMatrixAbs = Math.max(
    0.01,
    ...lstm.output_weight_matrix.values.flat().map((v) => Math.abs(v))
  );
  const splitChartData = iso.feature_splits.map((s) => ({
    feature: SHORT_FEATURE[s.feature] || s.feature,
    pct: s.pct,
    count: s.count,
  }));

  return (
    <div id="model-weights" className="flex flex-col gap-5">
      {/* Header strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-950/70 text-emerald-300 border border-emerald-500/45">
            <CheckCircle2 className="h-3 w-3" />
            Trained on {scaler.n_samples_seen} Healthy CWRU Samples
          </span>
          <span className="text-[11px] text-slate-400">{data.dataset}</span>
        </div>
        <button
          type="button"
          onClick={fetchModelInfo}
          className="flex items-center gap-1.5 text-cyan-300 hover:text-cyan-200 font-semibold cursor-pointer"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
          Refresh Snapshot
        </button>
      </div>

      {/* 1. Serialized Artifacts & Hyperparameter Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {artifacts.map((art) => {
          const isIso = art.filename.includes('isolation');
          const isLstm = art.filename.includes('lstm');
          return (
            <div
              key={art.filename}
              className="bg-[#04112b] rounded-xl p-4 border border-cyan-400/20 flex flex-col justify-between gap-2"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-mono text-xs font-bold text-cyan-100">
                    {isIso ? (
                      <GitBranch className="h-4 w-4 text-sky-400" />
                    ) : isLstm ? (
                      <Layers className="h-4 w-4 text-amber-400" />
                    ) : (
                      <HardDrive className="h-4 w-4 text-emerald-400" />
                    )}
                    {art.filename}
                  </div>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-cyan-950 text-cyan-200 border border-cyan-400/25">
                    {art.size_kb.toFixed(1)} KB
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1.5">{art.role}</p>
              </div>
              <div className="pt-2 border-t border-cyan-400/15 text-[11px] font-mono text-slate-300 flex flex-wrap justify-between gap-1">
                {isIso ? (
                  <>
                    <span>{iso.n_estimators} trees · {iso.total_nodes.toLocaleString()} nodes</span>
                    <span className="text-sky-300">offset_: {iso.offset.toFixed(4)}</span>
                  </>
                ) : isLstm ? (
                  <>
                    <span>{lstm.total_params.toLocaleString()} params · {lstm.layers.length} tensors</span>
                    <span className="text-amber-300">MSE thr: {lstm.saved_threshold.toFixed(4)}</span>
                  </>
                ) : (
                  <>
                    <span>{scaler.features.length} mean + {scaler.features.length} std</span>
                    <span className="text-emerald-300">{scaler.n_samples_seen} fit rows</span>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* 2. Charts: LSTM Weight Histogram + IF Split Share */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#04112b] rounded-xl p-4 border border-cyan-400/20 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-xs font-bold text-amber-200 uppercase tracking-wide">
                LSTM Weight Distribution ({lstm.total_params.toLocaleString()} Params)
              </h3>
              <p className="text-[11px] text-slate-400">
                16-bin distribution verifying converged, non-zero weights (zero NaNs)
              </p>
            </div>
            <span className="text-[10px] font-mono text-slate-300 bg-[#061c44] px-2 py-1 rounded border border-cyan-400/20">
              [{lstm.weight_summary.min.toFixed(2)}, {lstm.weight_summary.max.toFixed(2)}] · std {lstm.weight_summary.std.toFixed(3)}
            </span>
          </div>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={lstm.weight_histogram} margin={{ top: 6, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(56,189,248,0.12)" />
                <XAxis dataKey="bin_label" tick={{ fill: '#94a3b8', fontSize: 10 }} interval={1} />
                <YAxis tick={{ fill: '#94a3b8', fontSize: 10 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#04112b',
                    borderColor: 'rgba(34,211,238,0.35)',
                    fontSize: '11px',
                    color: '#e2e8f0',
                  }}
                />
                <Bar dataKey="count" name="Weights" fill="#f59e0b" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-[#04112b] rounded-xl p-4 border border-cyan-400/20 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-xs font-bold text-sky-200 uppercase tracking-wide">
                Isolation Forest Feature Split Share ({iso.internal_splits.toLocaleString()} Splits)
              </h3>
              <p className="text-[11px] text-slate-400">
                Proportion of random tree cuts across 150 trees (max depth {iso.depth_max})
              </p>
            </div>
            <span className="text-[10px] font-mono text-slate-300 bg-[#061c44] px-2 py-1 rounded border border-cyan-400/20">
              {iso.n_estimators} trees · max_samples {iso.max_samples}
            </span>
          </div>
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={splitChartData} margin={{ top: 6, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(56,189,248,0.12)" />
                <XAxis dataKey="feature" tick={{ fill: '#94a3b8', fontSize: 10 }} />
                <YAxis tick={{ fill: '#94a3b8', fontSize: 10 }} domain={[0, 25]} unit="%" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#04112b',
                    borderColor: 'rgba(34,211,238,0.35)',
                    fontSize: '11px',
                    color: '#e2e8f0',
                  }}
                />
                <Bar dataKey="pct" name="Split Share (%)" fill="#38bdf8" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 pt-2 border-t border-cyan-400/15 flex flex-wrap gap-1.5 text-[10px] font-mono text-slate-300">
            <span className="text-slate-400 font-sans">Sample Tree Roots:</span>
            {iso.sample_root_splits.map((r) => (
              <span
                key={r.tree_idx}
                className="px-1.5 py-0.5 rounded bg-[#061c44] border border-cyan-400/20 text-sky-200"
              >
                T{r.tree_idx}: {SHORT_FEATURE[r.feature] || r.feature} &lt; {r.z_threshold.toFixed(2)}σ
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* 3. LSTM output_layer.weight (6 x 16) Heatmap */}
      <div className="bg-[#04112b] rounded-xl p-4 border border-cyan-400/20">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-xs font-bold text-cyan-200 uppercase tracking-wide">
              LSTM Decoder Projection Matrix: output_layer.weight (6 &times; 16)
            </h3>
            <p className="text-[11px] text-slate-400">
              Learned weights mapping 16 latent temporal states back to the 6 reconstructed sensor channels (Blue &lt; 0, Red &gt; 0)
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[10px] font-mono border-separate border-spacing-0.5">
            <thead>
              <tr className="text-slate-400">
                <th className="text-left pr-2 py-1 font-sans">Channel \ Latent</th>
                {lstm.output_weight_matrix.cols.map((col) => (
                  <th key={col} className="text-center px-1 py-1">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lstm.output_weight_matrix.rows.map((rowName, rIdx) => (
                <tr key={rowName}>
                  <td className="pr-2 py-1 text-slate-300 font-sans font-semibold whitespace-nowrap">
                    {SHORT_FEATURE[rowName] || rowName}
                  </td>
                  {lstm.output_weight_matrix.values[rIdx].map((val, cIdx) => (
                    <td
                      key={cIdx}
                      title={`${rowName} <- z${cIdx}: ${val.toFixed(4)}`}
                      style={heatCellStyle(val, maxMatrixAbs)}
                      className="text-center px-1 py-1 rounded-[3px] min-w-[36px]"
                    >
                      {val.toFixed(2)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. Complete 10-Layer LSTM Tensor Inventory */}
      <div className="bg-[#04112b] rounded-xl border border-cyan-400/20 overflow-hidden">
        <div className="bg-[#061c44] px-4 py-2.5 border-b border-cyan-400/25 flex items-center justify-between">
          <h3 className="text-xs font-bold text-cyan-200 uppercase tracking-wide">
            PyTorch LSTM Autoencoder Layer Weights ({lstm.layers.length} Tensors · {lstm.total_params.toLocaleString()} Trainable Parameters)
          </h3>
          <span className="text-[11px] font-mono text-amber-300">
            seq_len={lstm.seq_len} · hidden={lstm.embedding_dim}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#05183b] text-cyan-300 text-[11px] uppercase tracking-wider border-b border-cyan-400/20">
              <tr>
                <th className="py-2 px-4">Tensor Name</th>
                <th className="py-2 px-4">Shape</th>
                <th className="py-2 px-4">Params</th>
                <th className="py-2 px-4">Min</th>
                <th className="py-2 px-4">Max</th>
                <th className="py-2 px-4">Mean</th>
                <th className="py-2 px-4">Std</th>
                <th className="py-2 px-4">L2 Norm</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cyan-950/80 font-mono text-slate-200">
              {lstm.layers.map((layer) => (
                <tr key={layer.name} className="hover:bg-cyan-950/35">
                  <td className="py-2 px-4 text-cyan-100 font-semibold">{layer.name}</td>
                  <td className="py-2 px-4 text-slate-300">[{layer.shape.join(' × ')}]</td>
                  <td className="py-2 px-4 text-amber-300 font-bold">{layer.params.toLocaleString()}</td>
                  <td className="py-2 px-4 text-sky-300">{layer.min.toFixed(4)}</td>
                  <td className="py-2 px-4 text-rose-300">{layer.max.toFixed(4)}</td>
                  <td className="py-2 px-4">{layer.mean.toFixed(4)}</td>
                  <td className="py-2 px-4">{layer.std.toFixed(4)}</td>
                  <td className="py-2 px-4 text-emerald-300">{layer.l2_norm.toFixed(4)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 5. Scientific Benchmark Evaluation Results */}
      {benchmark && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <div className="xl:col-span-5 bg-[#04112b] rounded-xl border border-cyan-400/20 overflow-hidden">
            <div className="bg-[#061c44] px-4 py-2.5 border-b border-cyan-400/25">
              <h3 className="text-xs font-bold text-cyan-200 uppercase tracking-wide">
                CWRU Contiguous Partition ({benchmark.cwru_samples.toLocaleString()} Samples)
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#05183b] text-cyan-300 text-[10px] uppercase border-b border-cyan-400/20">
                  <tr>
                    <th className="py-2 px-3">Metric</th>
                    <th className="py-2 px-3">IF</th>
                    <th className="py-2 px-3">LSTM</th>
                    <th className="py-2 px-3">Ensemble</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cyan-950/80 font-mono text-slate-200">
                  <tr>
                    <td className="py-2 px-3 font-sans text-slate-300">Accuracy</td>
                    <td className="py-2 px-3">{benchmark.cwru.isolation_forest.accuracy.toFixed(2)}%</td>
                    <td className="py-2 px-3">{benchmark.cwru.lstm_autoencoder.accuracy.toFixed(2)}%</td>
                    <td className="py-2 px-3 text-emerald-300 font-bold">{benchmark.cwru.dual_tier_ensemble.accuracy.toFixed(2)}%</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-sans text-slate-300">Precision</td>
                    <td className="py-2 px-3">{benchmark.cwru.isolation_forest.precision.toFixed(2)}%</td>
                    <td className="py-2 px-3">{benchmark.cwru.lstm_autoencoder.precision.toFixed(2)}%</td>
                    <td className="py-2 px-3 text-emerald-300 font-bold">{benchmark.cwru.dual_tier_ensemble.precision.toFixed(2)}%</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-sans text-slate-300">Recall</td>
                    <td className="py-2 px-3">{benchmark.cwru.isolation_forest.recall.toFixed(2)}%</td>
                    <td className="py-2 px-3">{benchmark.cwru.lstm_autoencoder.recall.toFixed(2)}%</td>
                    <td className="py-2 px-3 text-emerald-300 font-bold">{benchmark.cwru.dual_tier_ensemble.recall.toFixed(2)}%</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-sans text-slate-300">F1-Score</td>
                    <td className="py-2 px-3">{benchmark.cwru.isolation_forest.f1.toFixed(2)}%</td>
                    <td className="py-2 px-3">{benchmark.cwru.lstm_autoencoder.f1.toFixed(2)}%</td>
                    <td className="py-2 px-3 text-emerald-300 font-bold">{benchmark.cwru.dual_tier_ensemble.f1.toFixed(2)}%</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-sans text-slate-300">FPR (False Alarms)</td>
                    <td className="py-2 px-3">{benchmark.cwru.isolation_forest.fpr.toFixed(2)}%</td>
                    <td className="py-2 px-3">{benchmark.cwru.lstm_autoencoder.fpr.toFixed(2)}%</td>
                    <td className="py-2 px-3 text-cyan-200">{benchmark.cwru.dual_tier_ensemble.fpr.toFixed(2)}%</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-sans text-slate-300">Mean / P95 Latency</td>
                    <td className="py-2 px-3">{benchmark.latency_ms.if_mean}/{benchmark.latency_ms.if_p95}ms</td>
                    <td className="py-2 px-3">{benchmark.latency_ms.lstm_mean}/{benchmark.latency_ms.lstm_p95}ms</td>
                    <td className="py-2 px-3 text-amber-300">{benchmark.latency_ms.ens_mean}/{benchmark.latency_ms.ens_p95}ms</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="xl:col-span-7 bg-[#04112b] rounded-xl border border-cyan-400/20 overflow-hidden">
            <div className="bg-[#061c44] px-4 py-2.5 border-b border-cyan-400/25 flex items-center justify-between">
              <h3 className="text-xs font-bold text-cyan-200 uppercase tracking-wide">
                Per-Fault-Type F1-Score Across All {benchmark.per_fault.length} Scenarios
              </h3>
              <span className="text-[10px] font-mono text-slate-400">Updated {benchmark.generated_on}</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#05183b] text-cyan-300 text-[10px] uppercase border-b border-cyan-400/20">
                  <tr>
                    <th className="py-2 px-3">Fault Scenario</th>
                    <th className="py-2 px-3">IF F1</th>
                    <th className="py-2 px-3">LSTM F1</th>
                    <th className="py-2 px-3">Ensemble F1</th>
                    <th className="py-2 px-3">Detect Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cyan-950/80 font-mono text-slate-200">
                  {benchmark.per_fault.map((row) => (
                    <tr key={row.fault_name} className="hover:bg-cyan-950/35">
                      <td className="py-2 px-3 font-sans text-slate-200 font-semibold">{row.fault_name}</td>
                      <td className={`py-2 px-3 ${row.if_f1 < 80 ? 'text-amber-300' : 'text-sky-300'}`}>
                        {row.if_f1.toFixed(1)}%
                      </td>
                      <td className={`py-2 px-3 ${row.lstm_f1 < 50 ? 'text-rose-400 font-bold' : 'text-amber-300'}`}>
                        {row.lstm_f1.toFixed(1)}%
                      </td>
                      <td className="py-2 px-3 text-emerald-300 font-bold">{row.ens_f1.toFixed(1)}%</td>
                      <td className="py-2 px-3 font-sans text-slate-400">
                        {row.delay_steps} ({row.delay_sec})
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
