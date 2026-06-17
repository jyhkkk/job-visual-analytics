import { useEffect, useMemo, useState } from "react";
import { BubbleChart, CityTreemap, EmergingJobs, Heatmap, ParallelCoordinates, ScatterPlot } from "./charts/D3Charts.jsx";
import { BoxplotChart, CityFeatureBars, DonutRings, RadarChart, SalaryStackChart } from "./charts/ECharts.jsx";

const API_BASE = import.meta.env.DEV ? "http://127.0.0.1:3001" : "";

function Panel({ title, className = "", children }) {
  return (
    <section className={`panel ${className}`}>
      <div className="panel-title">{title}</div>
      <div className="panel-body">{children}</div>
    </section>
  );
}

function ControlPanel({ overview, mode, setMode }) {
  return (
    <section className="control-panel">
      <span>职位筛选条件:</span>
      <select defaultValue="F047">
        <option>F047</option>
        <option>K445</option>
        <option>B170</option>
      </select>
      <select defaultValue="type_BLfSmG">
        <option>type_BLfSmG</option>
        <option>type_NKZQoO</option>
      </select>
      <select value={mode} onChange={(event) => setMode(event.target.value)}>
        <option value="city">城市薪资比对</option>
        <option value="job">职业薪资比对</option>
        <option value="industry">行业薪资比对</option>
      </select>
      <button type="button">重置</button>
      <div className="control-stats">
        <span>{overview.rows?.toLocaleString()} 条招聘</span>
        <span>{overview.jobTitles?.toLocaleString()} 类职位</span>
        <span>{overview.cities} 个区域</span>
      </div>
    </section>
  );
}

function JobDetail({ profiles }) {
  return (
    <div className="detail-grid">
      {profiles.map((profile) => (
        <article key={profile.job_title} className="detail-card">
          <strong>{profile.job_title.slice(-8)}</strong>
          <span>平均工资 {Math.round(profile.salary)} 元</span>
          <span>城市 {profile.cities}</span>
          <span>学历 {profile.education}</span>
          <span>经验 {profile.experience}</span>
        </article>
      ))}
    </div>
  );
}

function JobHierarchy({ jobs }) {
  return (
    <div className="job-list">
      {jobs.slice(0, 10).map((job, index) => (
        <button key={job.job_title} className={index < 3 ? "job-item strong" : "job-item"} type="button" title={`${job.cluster} / ${job.job_title}`}>
          {job.job_title.slice(-12)}
        </button>
      ))}
    </div>
  );
}

export default function App() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [salaryMode, setSalaryMode] = useState("city");

  useEffect(() => {
    fetch(`${API_BASE}/api/dashboard`)
      .then((response) => {
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        return response.json();
      })
      .then(setData)
      .catch((err) => setError(err.message));
  }, []);

  const salaryPatterns = useMemo(() => data?.salaryPatterns?.[salaryMode] || [], [data, salaryMode]);

  if (error) {
    return (
      <main className="dashboard">
        <header className="dashboard-title">多变量招聘数据可视分析系统</header>
        <section className="placeholder">加载失败: {error}</section>
      </main>
    );
  }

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
      <ControlPanel overview={data.overview} mode={salaryMode} setMode={setSalaryMode} />
      <div className="dashboard-grid">
        <Panel title="多维度职位聚类概览图" className="scatter-panel">
          <ScatterPlot data={data.jobClusters} />
        </Panel>
        <Panel title="职位差异分析图" className="heat-panel">
          <Heatmap matrix={data.similarityMatrix} />
        </Panel>
        <Panel title="职位详细信息图" className="detail-panel">
          <JobDetail profiles={data.jobProfiles} />
        </Panel>
        <Panel title="多角度职业画像" className="bubble-panel">
          <BubbleChart data={data.bubbles} />
        </Panel>
        <Panel title="薪资对比盒须图" className="box-panel">
          <BoxplotChart boxes={data.salaryBox} />
        </Panel>
        <Panel title="职位画像总览" className="radar-panel">
          <RadarChart profiles={data.jobProfiles} />
        </Panel>
        <Panel title="职位层级列表" className="list-panel">
          <JobHierarchy jobs={data.jobClusters} />
        </Panel>
        <Panel title="行业动态平行坐标图" className="parallel-panel">
          <ParallelCoordinates data={data.industryDynamics} />
        </Panel>
        <Panel title="地域特征" className="city-bars-panel">
          <CityFeatureBars cityFeatures={data.cityFeatures} />
        </Panel>
        <Panel title="地域招聘活动画像" className="treemap-panel">
          <CityTreemap data={data.cityProfiles} />
        </Panel>
        <Panel title="新兴职业展示" className="emerging-panel">
          <EmergingJobs data={data.emergingJobs} />
        </Panel>
        <Panel title="薪酬模式挖掘视图" className="salary-stack-panel">
          <SalaryStackChart patterns={salaryPatterns} bins={data.salaryBins} />
        </Panel>
        <Panel title="薪酬模式对比环形图" className="rings-panel">
          <DonutRings rows={data.salaryModeRings} />
        </Panel>
      </div>
    </main>
  );
}
