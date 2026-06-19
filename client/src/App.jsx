import { memo, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { BubbleChart, CityTreemap, EmergingJobs, Heatmap, ParallelCoordinates, ScatterPlot } from "./charts/D3Charts.jsx";
import { BoxplotChart, CityFeatureBars, DonutRings, RadarChart, SalaryStackChart } from "./charts/ECharts.jsx";
import embeddedDashboard from "../../data/processed/dashboard.json";

const SIMILARITY_FEATURES = ["feature_salary", "feature_education", "feature_experience", "feature_city_num", "feature_total"];
const JOB_CLUSTER_ORDER = ["优薪技能型", "基薪普及型", "平薪新人型", "高薪管理型"];

function cosineSimilarity(left, right) {
  const dot = left.reduce((sum, value, index) => sum + value * right[index], 0);
  const leftNorm = Math.sqrt(left.reduce((sum, value) => sum + value * value, 0)) || 1;
  const rightNorm = Math.sqrt(right.reduce((sum, value) => sum + value * value, 0)) || 1;
  return Number(((dot / (leftNorm * rightNorm)) * 10).toFixed(3));
}

function similarityVector(job) {
  return SIMILARITY_FEATURES.map((key) => Number(job[key]) || 0);
}

function matrixJobs(allJobs, selectedIds) {
  const selectedSet = new Set(selectedIds);
  const selectedJobs = selectedIds.length >= 2 ? allJobs.filter((job) => selectedSet.has(job.job_title)) : [];
  if (selectedJobs.length >= 2) {
    return [...selectedJobs]
      .sort((left, right) => {
        const clusterDiff = JOB_CLUSTER_ORDER.indexOf(left.cluster) - JOB_CLUSTER_ORDER.indexOf(right.cluster);
        if (clusterDiff) return clusterDiff;
        return right.total - left.total;
      })
      .slice(0, 70);
  }

  const byCluster = new Map(JOB_CLUSTER_ORDER.map((cluster) => [cluster, []]));
  allJobs.forEach((job) => {
    if (!byCluster.has(job.cluster)) byCluster.set(job.cluster, []);
    byCluster.get(job.cluster).push(job);
  });
  return JOB_CLUSTER_ORDER.flatMap((cluster) =>
    (byCluster.get(cluster) || [])
      .slice()
      .sort((left, right) => right.total - left.total)
      .slice(0, 18),
  ).slice(0, 70);
}

function cosineSimilarityMatrix(vectors) {
  const norms = vectors.map((v) => {
    const sumSq = v.reduce((s, val) => s + val * val, 0);
    return Math.sqrt(sumSq) || 1;
  });
  const normalized = vectors.map((v, i) => v.map((val) => val / norms[i]));
  return normalized.map((a) =>
    normalized.map((b) => {
      const dot = a.reduce((s, val, k) => s + val * b[k], 0);
      return Number((dot * 10).toFixed(3));
    }),
  );
}

function buildSimilarityMatrix(allJobs, selectedIds) {
  const selectedSet = new Set(selectedIds);
  const selectedJobs = selectedIds.length >= 2 ? allJobs.filter((job) => selectedSet.has(job.job_title)) : [];
  const jobs = matrixJobs(allJobs, selectedIds);
  const vectors = jobs.map(similarityVector);
  const similarity = cosineSimilarityMatrix(vectors);
  const values = [];
  let min = Infinity;
  let max = -Infinity;
  for (let row = 0; row < jobs.length; row += 1) {
    for (let column = 0; column < jobs.length; column += 1) {
      const value = similarity[row][column];
      min = Math.min(min, value);
      max = Math.max(max, value);
      values.push({
        x: jobs[column].job_title,
        y: jobs[row].job_title,
        value,
        xCluster: jobs[column].cluster,
        yCluster: jobs[row].cluster,
      });
    }
  }
  return {
    ids: jobs.map((job) => job.job_title),
    clusters: jobs.map((job) => job.cluster),
    values,
    extent: [min, max],
    source: selectedJobs.length >= 2 ? "selection" : "default",
  };
}

function toJobProfile(job) {
  if (!job) return null;
  return {
    job_title: job.job_title,
    total: job.total,
    salary: job.salary_ave,
    cities: job.city_num,
    industries: job.industry_num,
    companies: Math.max(1, Math.round((Number(job.total) || 0) / 10)),
    education: job.education_avg,
    experience: job.experience_avg,
  };
}

function makeBox(job) {
  if (!job) return null;
  return {
    name: job.job_title.slice(0, 3) + "...",
    values: [job.salary_min, job.salary_q1, job.salary_median, job.salary_q3, job.salary_max].map((value) => Math.round(Number(value) || 0)),
  };
}

function makePortrait(jobs, educationLookup, experienceLookup) {
  const pair = jobs.slice(0, 2);
  const roles = ["控制台选中职位", "层级推荐职位"];
  const labels = {
    overview: "职位总览",
    city: "行政区域",
    salary: "薪酬",
    experience: "经验要求",
    education: "学历要求",
    company: "企业",
    industry: "行业类别",
  };
  const dimensions = Object.fromEntries(Object.entries(labels).map(([key, label]) => [key, { label, rows: [] }]));
  pair.forEach((job, index) => {
    const base = { jobId: job.job_title, jobShort: job.job_title.slice(-6), role: roles[index] };
    [
      ["招聘总数", job.total],
      ["平均工资", Math.round(job.salary_ave)],
      ["行政区域总数", job.city_num],
      ["行业类别总数", job.industry_num],
      ["平均学历要求值", Number(job.education_avg).toFixed(2)],
      ["平均工作经验值", Number(job.experience_avg).toFixed(2)],
    ].forEach(([name, value]) => dimensions.overview.rows.push({ ...base, name, value: Number(value) }));
    [
      ["city", job.primary_city, job.city_num],
      ["salary", job.primary_salary_bin, job.total],
      ["experience", job.primary_experience, job.total],
      ["education", job.primary_education, job.total],
      ["company", job.primary_company, Math.max(1, Math.round(job.total / 10))],
      ["industry", job.primary_industry, job.industry_num],
    ].forEach(([key, name, value]) => dimensions[key].rows.push({ ...base, name, value: Number(value) || 1 }));
  });
  return {
    jobs: pair.map((job, index) => ({ jobId: job.job_title, jobShort: job.job_title.slice(-6), role: roles[index] })),
    dimensions,
    educationLookup,
    experienceLookup,
  };
}

function makePortraitFromIds(jobIds, portraits, educationLookup, experienceLookup, source = "control") {
  const roles = source === "职位差异分析图" ? ["X职位", "Y职位"] : ["控制台选中职位", "层级推荐职位"];
  const labels = {
    overview: "职位总览",
    city: "行政区域",
    salary: "薪酬",
    experience: "经验要求",
    education: "学历要求",
    company: "企业",
    industry: "行业类别",
  };
  const dimensions = Object.fromEntries(Object.entries(labels).map(([key, label]) => [key, { label, rows: [] }]));
  const jobs = jobIds
    .slice(0, 2)
    .map((jobId, index) => {
      const portrait = portraits[jobId];
      if (!portrait) return null;
      const base = {
        jobId,
        jobShort: jobId.slice(-6),
        role: roles[index],
      };
      [
        ["招聘总数", portrait.summary.total],
        ["平均工资", Math.round(portrait.summary.salary)],
        ["行政区域总数", portrait.summary.cities],
        ["行业类别总数", portrait.summary.industries],
        ["企业总数", portrait.summary.companies],
        ["平均学历要求值", Number(portrait.summary.education).toFixed(2)],
        ["平均工作经验值", Number(portrait.summary.experience).toFixed(2)],
      ].forEach(([name, value]) => dimensions.overview.rows.push({ ...base, name, value: Number(value) }));
      Object.entries(portrait.dimensions || {}).forEach(([dimension, rows]) => {
        rows.forEach((row) => dimensions[dimension]?.rows.push({ ...base, ...row }));
      });
      return { ...base };
    })
    .filter(Boolean);

  return {
    jobs,
    dimensions,
    educationLookup,
    experienceLookup,
    source,
  };
}

function topRows(rows, key, labelKey = "name", valueKey = "value", limit = 12) {
  const counts = new Map();
  rows.forEach((row) => {
    const label = row[key];
    if (!label) return;
    counts.set(label, (counts.get(label) || 0) + Number(row.total || 1));
  });
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([name, value]) => ({ [labelKey]: name, [valueKey]: value }));
}

function buildHierarchyRows(allJobs, selectedJob, filteredJobs) {
  if (!selectedJob) return [];
  const candidatePool = allJobs.filter((job) => job.job_title !== selectedJob.job_title);
  const selectedVector = similarityVector(selectedJob);
  const scored = candidatePool
    .map((job) => ({
      job,
      similarity: cosineSimilarity(selectedVector, similarityVector(job)),
    }))
    .filter((row) => Number.isFinite(row.similarity));
  const same = scored
    .filter((row) => row.similarity >= 6)
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, 5)
    .map((row) => ({ ...row, tier: 0, type: "同族职业" }));
  const near = scored
    .filter((row) => row.similarity >= 0 && row.similarity < 6)
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, 2)
    .map((row) => ({ ...row, tier: 1, type: "近缘职业" }));
  const different = scored
    .filter((row) => row.similarity < 0)
    .sort((a, b) => a.similarity - b.similarity)
    .slice(0, 3)
    .map((row) => ({ ...row, tier: 2, type: "异类职业" }));
  const rows = [...same, ...near, ...different];
  if (rows.length >= 10) return rows.slice(0, 10);
  const used = new Set(rows.map((row) => row.job.job_title));
  const fill = scored
    .filter((row) => !used.has(row.job.job_title))
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, 10 - rows.length)
    .map((row) => ({
      ...row,
      tier: row.similarity >= 6 ? 0 : row.similarity >= 0 ? 1 : 2,
      type: row.similarity >= 6 ? "同族职业" : row.similarity >= 0 ? "近缘职业" : "异类职业",
    }));
  return [...rows, ...fill].slice(0, 10);
}

function makeRightData(data, controls, recommendedJobCode) {
  const jobs = data.jobClusters;
  const jobById = new Map(jobs.map((job) => [job.job_title, job]));
  const query = controls.jobCode.trim();
  const hasActiveFilters = Boolean(
    controls.city ||
    controls.industry ||
    controls.experience ||
    controls.education ||
    controls.salaryBin ||
    query ||
    Number(controls.minRecruit) > 10,
  );
  const filterCounts = new Map();
  (data.filterRows || []).forEach(([jobId, city, industry, experience, education, salaryBin]) => {
    if (controls.city && city !== controls.city) return;
    if (controls.industry && industry !== controls.industry) return;
    if (controls.experience && experience !== controls.experience) return;
    if (controls.education && education !== controls.education) return;
    if (controls.salaryBin && salaryBin !== controls.salaryBin) return;
    filterCounts.set(jobId, (filterCounts.get(jobId) || 0) + 1);
  });
  const matchingBeforeThreshold = Array.from(filterCounts.entries()).filter(([jobId]) => !query || jobId.includes(query));
  const filteredIds = Array.from(filterCounts.entries())
    .filter(([jobId, count]) => count >= Number(controls.minRecruit) && (!query || jobId.includes(query)))
    .sort((a, b) => b[1] - a[1])
    .map(([jobId, count]) => ({ ...jobById.get(jobId), filtered_total: count }))
    .filter((job) => job.job_title);
  const result = filteredIds;
  const selected = query ? result.find((job) => job.job_title.includes(query)) || result[0] : result[0];
  const hierarchyRows = buildHierarchyRows(jobs, selected, result);
  const recommended =
    (recommendedJobCode && jobById.get(recommendedJobCode)?.job_title !== selected?.job_title ? jobById.get(recommendedJobCode) : null) ||
    hierarchyRows[0]?.job ||
    result.find((job) => job.job_title !== selected?.job_title) ||
    jobs.find((job) => job.job_title !== selected?.job_title) ||
    selected;
  const pair = [selected, recommended].filter(Boolean);
  const pairIds = pair.map((job) => job.job_title);
  const profileRoles = ["控制台选中职位", "层级推荐职位"];
  const profiles = pairIds
    .map((jobId, index) => {
      const summary = data.jobPortraits?.[jobId]?.summary;
      const profile = summary ? { ...summary, job_title: summary.job_title || jobId } : toJobProfile(jobById.get(jobId));
      return profile ? { ...profile, roleLabel: profileRoles[index] } : null;
    })
    .filter(Boolean);
  const selectedCity = controls.city || data.cityProfiles?.[0]?.city || data.cityFeatures?.city || "";
  const cityFeatures = data.cityFeaturesByCity?.[selectedCity] || data.cityFeatures || { city: selectedCity || "筛选结果", jobs: [], industries: [] };
  const remainingRecruitTotal = result.reduce((sum, job) => sum + Number(job.filtered_total ?? job.total ?? 0), 0);
  return {
    filteredJobs: result,
    filterSummary: {
      active: hasActiveFilters,
      isEmpty: result.length === 0,
      matchCount: result.length,
      beforeThresholdCount: matchingBeforeThreshold.length,
      remainingRecruitTotal,
      minRecruit: Number(controls.minRecruit),
      selectedCity: controls.city || "",
      selectedJob: selected?.job_title || "",
      recommendedJob: recommended?.job_title || "",
    },
    hierarchyRows,
    profiles,
    portrait: makePortraitFromIds(
      pairIds,
      data.jobPortraits || {},
      data.multiPortrait.educationLookup,
      data.multiPortrait.experienceLookup,
      "控制台/层级推荐",
    ),
    salaryBox: pairIds.map((jobId) => ({
      name: jobId.slice(-6),
      values: data.jobPortraits?.[jobId]?.summary?.salaryBox || makeBox(jobById.get(jobId)).values,
    })),
    cityFeatures,
    cityProfiles: data.cityProfiles || [],
    citySimilarities: data.citySimilarities || {},
    industryDynamics: data.industryDynamics || [],
    salaryPatterns: Object.entries(
      result.reduce((acc, job) => {
        const category = job.cluster;
        const bin = job.primary_salary_bin;
        const key = `${category}::${bin}`;
        acc[key] = acc[key] || { category, salary_bin: bin, value: 0 };
        acc[key].value += job.total;
        return acc;
      }, {}),
    ).map(([, row]) => row),
    salaryModeRings: [
      ...topRows(result, "primary_salary_bin", "name", "value", 5).map((row) => ({ mode: "筛选结果", ring: "薪资范围", ...row })),
      ...topRows(result, "primary_education", "name", "value", 5).map((row) => ({ mode: "筛选结果", ring: "学历要求", ...row })),
      ...topRows(result, "primary_experience", "name", "value", 5).map((row) => ({ mode: "筛选结果", ring: "经验要求", ...row })),
    ],
    emergingJobs: data.emergingJobs || [],
  };
}

function Panel({ title, className = "", children }) {
  return (
    <section className={`panel ${className}`}>
      <div className="panel-title">{title}</div>
      <div className="panel-body">{children}</div>
    </section>
  );
}

function EmptyFilterState({ summary }) {
  return (
    <div className="filter-empty-state">
      <strong>当前筛选无匹配职位</strong>
      <span>命中 {summary?.beforeThresholdCount || 0} 个职位，但没有职位达到当前职位总数阈值 {summary?.minRecruit || 10}。</span>
      <span>降低滑条阈值，或点击“重置”清空筛选条件。</span>
    </div>
  );
}

function ControlPanel({ overview, options, controls, setControls, summary }) {
  const update = (key, value) => setControls((current) => ({ ...current, [key]: value }));
  const reset = () =>
    setControls({
      city: "",
      industry: "",
      experience: "",
      education: "",
      salaryBin: "",
      jobCode: "",
      minRecruit: 10,
    });
  const statusText = summary?.isEmpty
    ? `无匹配｜阈值 ${summary.minRecruit}`
    : `命中 ${summary?.matchCount ?? 0} 个职位｜招聘 ${Number(summary?.remainingRecruitTotal || 0).toLocaleString("zh-CN")} 条`;
  return (
    <section className="control-panel">
      <div className="control-title">
        <span>控制台</span>
        <span className={summary?.isEmpty ? "control-status warning" : "control-status"}>{statusText}</span>
      </div>
      <div className="control-fields">
        <span>职位筛选条件:</span>
        <select value={controls.city} onChange={(event) => update("city", event.target.value)}>
          <option value="">行政区域</option>
          {options.cities.map((item) => (
            <option key={item.name} value={item.name}>{item.name}</option>
          ))}
        </select>
        <select value={controls.industry} onChange={(event) => update("industry", event.target.value)}>
          <option value="">行业类别</option>
          {options.industries.map((item) => (
            <option key={item.name} value={item.name}>{item.name}</option>
          ))}
        </select>
        <select value={controls.experience} onChange={(event) => update("experience", event.target.value)}>
          <option value="">经验要求</option>
          {options.experiences.map((item) => (
            <option key={item.name} value={item.name}>{item.name}</option>
          ))}
        </select>
        <select value={controls.education} onChange={(event) => update("education", event.target.value)}>
          <option value="">学历要求</option>
          {options.educations.map((item) => (
            <option key={item.name} value={item.name}>{item.name}</option>
          ))}
        </select>
        <select value={controls.salaryBin} onChange={(event) => update("salaryBin", event.target.value)}>
          <option value="">薪资范围</option>
          {options.salaryBins.map((item) => (
            <option key={item.name} value={item.name}>{item.name}</option>
          ))}
        </select>
        <button type="button" onClick={reset}>重置</button>
        <input type="search" list="job-code-options" value={controls.jobCode} placeholder="请输入职位代码" onChange={(event) => update("jobCode", event.target.value)} />
        <datalist id="job-code-options">
          {options.jobs.map((item) => (
            <option key={item.name} value={item.name} />
          ))}
        </datalist>
      </div>
      <div className="control-range">
        <input
          type="range"
          min="10"
          max={options.maxRecruit || 3358}
          value={controls.minRecruit}
          style={{
            "--range-progress": `${Math.max(0, Math.min(100, ((Number(controls.minRecruit) - 10) / Math.max(1, (Number(options.maxRecruit) || 3358) - 10)) * 100))}%`,
          }}
          onChange={(event) => update("minRecruit", Number(event.target.value))}
        />
        <div className="control-range-labels">
          <span>10</span>
          <span>100</span>
          <span>1000(职位总数)</span>
          <span>2000</span>
          <span>{(options.maxRecruit || overview.jobTitles)?.toLocaleString()}</span>
        </div>
      </div>
    </section>
  );
}

function JobDetail({ profiles }) {
  const [hoveredBar, setHoveredBar] = useState(null);
  const metrics = [
    { key: "salary", label: "薪酬情况", format: (value) => Math.round(value).toLocaleString() },
    { key: "cities", label: "城市数量", format: (value) => Number(value).toFixed(0) },
    { key: "education", label: "平均教育程度", format: (value) => Number(value).toFixed(2) },
    { key: "experience", label: "平均经验程度", format: (value) => Number(value).toFixed(2) },
  ];
  const seenProfileIds = new Set();
  const pair = profiles
    .filter((profile) => {
      if (!profile?.job_title || seenProfileIds.has(profile.job_title)) return false;
      seenProfileIds.add(profile.job_title);
      return true;
    })
    .slice(0, 2);
  if (pair.length < 2) {
    return <div className="detail-empty">点击职位差异矩阵中的色块查看两个职位的详细信息</div>;
  }

  return (
    <div className="job-detail-chart">
      <div className="detail-caption">
        <span>左：X职位</span>
        <span>右：Y职位</span>
      </div>
      <div className="detail-chart-grid">
        {metrics.map((metric) => {
          const max = Math.max(...pair.map((profile) => Number(profile[metric.key]) || 0), 1);
          return (
            <div key={metric.key} className="metric-panel">
              <div className="mini-bars">
                {pair.map((profile, index) => {
                  const value = Number(profile[metric.key]) || 0;
                  const height = Math.max(8, (value / max) * 94);
                  return (
                    <button
                      key={`bar-${index}-${metric.key}`}
                      type="button"
                      className={`mini-bar ${index === 0 ? "x-job" : "y-job"}`}
                      aria-label={`${index === 0 ? "X职位" : "Y职位"} ${metric.label} ${metric.format(value)}`}
                      style={{ height: `${height}%` }}
                      onMouseEnter={() =>
                        setHoveredBar({
                          id: profile.job_title,
                          label: metric.label,
                          value: metric.format(value),
                        })
                      }
                      onMouseLeave={() => setHoveredBar(null)}
                    >
                      <span>{metric.format(value)}</span>
                    </button>
                  );
                })}
              </div>
              <div className="mini-axis" />
              <div className="metric-label">{metric.label}</div>
            </div>
          );
        })}
      </div>
      {hoveredBar ? (
        <div className="detail-tooltip">
          <span>id: {hoveredBar.id}</span>
          <span>{hoveredBar.label}</span>
          <strong>数值: {hoveredBar.value}</strong>
        </div>
      ) : null}
    </div>
  );
}

function JobHierarchy({ rows, selectedJobCode, onPickJob }) {
  const [hovered, setHovered] = useState(null);
  const tierMeta = [
    { tier: 0, title: "第一层级", type: "同族职业", range: "[6,10]" },
    { tier: 1, title: "第二层级", type: "近缘职业", range: "[0,6)" },
    { tier: 2, title: "第三层级", type: "异类职业", range: "[-10,0)" },
  ];
  const rowsByTier = new Map(tierMeta.map(({ tier }) => [tier, rows.filter((row) => row.tier === tier)]));

  return (
    <div className="job-hierarchy-shell" onMouseLeave={() => setHovered(null)}>
      <div className="job-list">
        {tierMeta.map(({ tier, title, type, range }) => {
          const tierRows = rowsByTier.get(tier) || [];
          return (
            <div key={tier} className={`job-tier-block tier-${tier}`} style={{ "--tier-size": Math.max(1, tierRows.length) }}>
              {tierRows.map(({ job, similarity }) => (
                <button
                  key={job.job_title}
                  className={`job-item tier-${tier} ${selectedJobCode === job.job_title ? "active" : ""}`}
                  type="button"
                  aria-label={`${job.job_title} ${type} 相似度 ${similarity}`}
                  onClick={() => onPickJob?.(job.job_title)}
                  onMouseEnter={(event) => {
                    const rect = event.currentTarget.getBoundingClientRect();
                    setHovered({
                      jobId: job.job_title,
                      similarity,
                      type,
                      title,
                      range,
                      x: rect.left + rect.width / 2,
                      y: rect.top,
                    });
                  }}
                >
                  <span>{job.job_title.slice(-16)}</span>
                </button>
              ))}
            </div>
          );
        })}
      </div>
      {hovered
        ? createPortal(
          <div className="job-hierarchy-tooltip" style={{ left: hovered.x, top: hovered.y, transform: "translate(-50%, calc(-100% - 8px))" }}>
            <span>ID: {hovered.jobId}</span>
            <strong>相似度: {Number(hovered.similarity).toFixed(3)}</strong>
            <span>类别: {hovered.type}</span>
            <span>{hovered.title} {hovered.range}</span>
          </div>,
          document.body
        )
        : null}
    </div>
  );
}

function LinkedJobPanels({ data, pickedPair, onPickPair }) {
  const [selectedJobIds, setSelectedJobIds] = useState([]);

  const similarityMatrix = useMemo(() => buildSimilarityMatrix(data.jobClusters, selectedJobIds), [data.jobClusters, selectedJobIds]);
  const jobById = useMemo(() => new Map(data.jobClusters.map((job) => [job.job_title, job])), [data.jobClusters]);
  const detailProfiles = useMemo(() => {
    const pairIds = Array.from(new Set(pickedPair || similarityMatrix.ids.slice(0, 2))).slice(0, 2);
    const profiles = pairIds.map((id) => toJobProfile(jobById.get(id))).filter(Boolean).slice(0, 2);
    return profiles.length >= 2 ? profiles : data.jobProfiles.slice(0, 2);
  }, [data.jobProfiles, jobById, pickedPair, similarityMatrix.ids]);

  const handleScatterSelection = (ids) => {
    setSelectedJobIds(ids);
    onPickPair?.(null);
  };

  return (
    <>
      <Panel title="多维度职位聚类概览图" className="scatter-panel">
        <ScatterPlot data={data.jobClusters} selectedIds={selectedJobIds} focusIds={pickedPair || []} onSelectionChange={handleScatterSelection} />
      </Panel>
      <Panel title="职位差异分析图" className="heat-panel">
        <Heatmap matrix={similarityMatrix} onPickPair={(pair) => onPickPair?.(Array.from(new Set(pair)).slice(0, 2))} selectedPair={pickedPair} />
      </Panel>
      <Panel title="职位详细信息图" className="detail-panel">
        <JobDetail profiles={detailProfiles} />
      </Panel>
    </>
  );
}

const StaticPanels = memo(function StaticPanels({ data, rightData, setControls, citySelectionSource, selectedRecommendedJob, setRecommendedJobCode }) {
  const activeRecommendedJob = selectedRecommendedJob || rightData.profiles?.[1]?.job_title || "";
  const noFilterMatches = rightData.filterSummary?.isEmpty;
  const handleFeaturePick = ({ dimension, name, jobId, localOnly }) => {
    if (localOnly) return;
    if (dimension === "city") {
      setControls((current) => ({
        ...current,
        city: name,
      }), "portrait");
      return;
    }
    const fieldMap = {
      city: "city",
      industry: "industry",
      salary: "salaryBin",
      experience: "experience",
      education: "education",
    };
    setControls((current) => ({
      ...current,
      jobCode: jobId || current.jobCode,
      ...(fieldMap[dimension] ? { [fieldMap[dimension]]: name } : {}),
    }));
  };
  const handleCityPick = (city) => {
    setControls((current) => ({
      ...current,
      city,
    }), "treemap");
  };
  const handleEmergingPick = (jobCode) => {
    setControls((current) => ({
      ...current,
      jobCode,
    }));
  };

  return (
    <>
      <Panel title="多角度职业画像" className="bubble-panel">
        {noFilterMatches ? <EmptyFilterState summary={rightData.filterSummary} /> : <BubbleChart portrait={rightData.portrait} onFeaturePick={handleFeaturePick} />}
      </Panel>
      <Panel title="薪资对比盒须图" className="box-panel">
        {noFilterMatches ? <EmptyFilterState summary={rightData.filterSummary} /> : <BoxplotChart boxes={rightData.salaryBox} />}
      </Panel>
      <Panel title="职位画像总览" className="radar-panel">
        {noFilterMatches ? <EmptyFilterState summary={rightData.filterSummary} /> : <RadarChart profiles={rightData.radarProfiles || rightData.profiles} />}
      </Panel>
      <Panel title="职位层级列表" className="list-panel">
        {noFilterMatches ? <EmptyFilterState summary={rightData.filterSummary} /> : <JobHierarchy rows={rightData.hierarchyRows} selectedJobCode={activeRecommendedJob} onPickJob={setRecommendedJobCode} />}
      </Panel>
      <Panel title="行业动态平行坐标图" className="parallel-panel">
        <ParallelCoordinates data={rightData.industryDynamics} />
      </Panel>
      <Panel title="地域特征" className="city-bars-panel">
        <CityFeatureBars cityFeatures={rightData.cityFeatures} />
      </Panel>
      <Panel title="地域招聘活动画像" className="treemap-panel">
        <CityTreemap
          data={rightData.cityProfiles}
          selectedCity={rightData.filterSummary?.selectedCity || ""}
          similarities={rightData.citySimilarities}
          showSimilar={citySelectionSource === "treemap"}
          onPickCity={handleCityPick}
        />
      </Panel>
      <Panel title="新兴职业展示" className="emerging-panel">
        <EmergingJobs data={rightData.emergingJobs} onPickJob={handleEmergingPick} />
      </Panel>
      <Panel title="薪酬模式挖掘视图" className="salary-stack-panel">
        <SalaryStackChart patternSets={data.salaryPatterns} bins={data.salaryBins} />
      </Panel>
      <Panel title="薪酬模式对比环形图" className="rings-panel">
        <DonutRings rows={data.salaryModeRings} />
      </Panel>
    </>
  );
});

export default function App() {
  const [data] = useState(embeddedDashboard);
  const [controls, setControls] = useState({
    city: "",
    industry: "",
    experience: "",
    education: "",
    salaryBin: "",
    jobCode: "",
    minRecruit: 10,
  });
  const [recommendedJobCode, setRecommendedJobCode] = useState("");
  const [matrixPair, setMatrixPair] = useState(null);
  const [citySelectionSource, setCitySelectionSource] = useState("none");
  const updateControls = (updater, source = "control") => {
    setMatrixPair(null);
    setRecommendedJobCode("");
    setCitySelectionSource(source);
    setControls(updater);
  };
  const updateRecommendedJobCode = (jobCode) => {
    setMatrixPair(null);
    setRecommendedJobCode(jobCode);
  };
  const baseRightData = useMemo(() => makeRightData(data, controls, recommendedJobCode), [data, controls, recommendedJobCode]);
  const linkedPortrait = useMemo(() => {
    if (!matrixPair || matrixPair.length < 2) return baseRightData.portrait;
    return makePortraitFromIds(
      matrixPair,
      data.jobPortraits || {},
      data.multiPortrait.educationLookup,
      data.multiPortrait.experienceLookup,
      "职位差异分析图",
    );
  }, [baseRightData.portrait, data.jobPortraits, data.multiPortrait.educationLookup, data.multiPortrait.experienceLookup, matrixPair]);
  const linkedRadarProfiles = useMemo(() => {
    if (!matrixPair || matrixPair.length < 2) return baseRightData.profiles;
    const jobById = new Map(data.jobClusters.map((job) => [job.job_title, job]));
    const roleLabels = ["X职位", "Y职位"];
    const profiles = matrixPair
      .slice(0, 2)
      .map((jobId, index) => {
        const summary = data.jobPortraits?.[jobId]?.summary;
        const profile = summary ? { ...summary, job_title: summary.job_title || jobId } : toJobProfile(jobById.get(jobId));
        return profile ? { ...profile, roleLabel: roleLabels[index] } : null;
      })
      .filter(Boolean);
    return profiles.length >= 2 ? profiles : baseRightData.profiles;
  }, [baseRightData.profiles, data.jobClusters, data.jobPortraits, matrixPair]);
  const linkedSalaryBox = useMemo(() => {
    if (!matrixPair || matrixPair.length < 2) return baseRightData.salaryBox;
    const jobById = new Map(data.jobClusters.map((job) => [job.job_title, job]));
    const roleLabels = ["X职位", "Y职位"];
    const boxes = matrixPair
      .slice(0, 2)
      .map((jobId) => {
        const values = data.jobPortraits?.[jobId]?.summary?.salaryBox || makeBox(jobById.get(jobId))?.values;
        return values ? { name: jobId.slice(-6), values } : null;
      })
      .filter(Boolean);
    return boxes.length >= 2 ? boxes : baseRightData.salaryBox;
  }, [baseRightData.salaryBox, data.jobClusters, data.jobPortraits, matrixPair]);
  const rightData = useMemo(
    () => ({ ...baseRightData, portrait: linkedPortrait, radarProfiles: linkedRadarProfiles, salaryBox: linkedSalaryBox }),
    [baseRightData, linkedPortrait, linkedRadarProfiles, linkedSalaryBox],
  );

  if (!data) {
    return (
      <main className="dashboard">
        <header className="dashboard-title">多变量招聘数据可视分析系统</header>
        <section className="placeholder">正在加载预处理数据...</section>
      </main>
    );
  }

  return (
    <main className="dashboard">
      <header className="dashboard-title">多变量招聘数据可视分析系统</header>
      <div className="dashboard-grid">
        <LinkedJobPanels data={data} pickedPair={matrixPair} onPickPair={setMatrixPair} />
        <ControlPanel overview={data.overview} options={data.controlOptions} controls={controls} setControls={updateControls} summary={rightData.filterSummary} />
        <StaticPanels
          data={data}
          rightData={rightData}
          setControls={updateControls}
          citySelectionSource={citySelectionSource}
          selectedRecommendedJob={recommendedJobCode}
          setRecommendedJobCode={updateRecommendedJobCode}
        />
      </div>
    </main>
  );
}
