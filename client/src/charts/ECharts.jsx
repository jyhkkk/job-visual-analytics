import { useEffect, useRef } from "react";
import * as echarts from "echarts";

function useEChart(option) {
  const ref = useRef(null);

  useEffect(() => {
    if (!ref.current) return undefined;
    const chart = echarts.init(ref.current, null, { renderer: "canvas" });
    chart.setOption(option);
    const resize = () => chart.resize();
    window.addEventListener("resize", resize);
    return () => {
      window.removeEventListener("resize", resize);
      chart.dispose();
    };
  }, [option]);

  return ref;
}

function ChartBox({ option }) {
  const ref = useEChart(option);
  return <div ref={ref} className="chart-canvas" />;
}

export function RadarChart({ profiles }) {
  const indicators = [
    { name: "招聘总数", max: 5000 },
    { name: "平均工资", max: 40000 },
    { name: "行政区域", max: 400 },
    { name: "行业类别", max: 160 },
    { name: "学历要求", max: 9 },
    { name: "经验要求", max: 9 },
  ];
  const option = {
    color: ["#1f83b4", "#21a786"],
    tooltip: {},
    radar: { indicator: indicators, radius: "62%" },
    series: [
      {
        type: "radar",
        data: profiles.map((item) => ({
          name: item.job_title.slice(-6),
          value: [item.total, item.salary, item.cities, item.industries, item.education, item.experience],
        })),
      },
    ],
  };
  return <ChartBox option={option} />;
}

export function BoxplotChart({ boxes }) {
  const option = {
    color: ["#2f83b8"],
    tooltip: { trigger: "item" },
    xAxis: { type: "category", data: boxes.map((item) => item.name), axisLabel: { fontSize: 10 } },
    yAxis: { type: "value", name: "薪资" },
    grid: { left: 42, right: 12, top: 24, bottom: 28 },
    series: [{ type: "boxplot", data: boxes.map((item) => item.values) }],
  };
  return <ChartBox option={option} />;
}

export function SalaryStackChart({ patterns, bins }) {
  const categories = [...new Set(patterns.map((item) => item.category))];
  const series = bins.map((bin) => ({
    name: bin,
    type: "bar",
    stack: "salary",
    emphasis: { focus: "series" },
    data: categories.map((category) => {
      const match = patterns.find((item) => item.category === category && item.salary_bin === bin);
      return match ? match.value : 0;
    }),
  }));
  const option = {
    color: ["#d8e8f5", "#9fc6dc", "#61a9c2", "#26977f", "#0c665c"],
    tooltip: { trigger: "axis" },
    legend: { top: 0, textStyle: { fontSize: 10 } },
    grid: { left: 58, right: 12, top: 36, bottom: 36 },
    xAxis: { type: "value" },
    yAxis: { type: "category", data: categories, axisLabel: { fontSize: 10 } },
    series,
  };
  return <ChartBox option={option} />;
}

export function DonutRings({ rows }) {
  const modes = [...new Set(rows.map((item) => item.mode))].slice(0, 6);
  const firstMode = modes[0];
  const selected = rows.filter((item) => item.mode === firstMode);
  const ringMap = {
    薪资范围: ["0%", "28%"],
    学历要求: ["36%", "56%"],
    经验要求: ["64%", "82%"],
  };
  const option = {
    color: ["#1f83b4", "#56b2a5", "#b7cc74", "#ebc85a", "#b8d2e8", "#7aa6ca"],
    tooltip: { trigger: "item" },
    title: { text: firstMode || "薪酬模式", left: "center", top: "42%", textStyle: { fontSize: 12 } },
    series: Object.entries(ringMap).map(([ring, radius]) => ({
      name: ring,
      type: "pie",
      radius,
      label: { show: false },
      data: selected.filter((item) => item.ring === ring).map((item) => ({ name: item.name, value: item.value })),
    })),
  };
  return <ChartBox option={option} />;
}

export function CityFeatureBars({ cityFeatures }) {
  const jobs = cityFeatures?.jobs || [];
  const industries = cityFeatures?.industries || [];
  const labels = [...new Set([...jobs.map((item) => item.name.slice(-6)), ...industries.map((item) => item.name.replace("type_", ""))])];
  const option = {
    color: ["#17a085", "#1f77b4"],
    tooltip: { trigger: "axis" },
    legend: { top: 0 },
    grid: { left: 70, right: 14, top: 34, bottom: 18 },
    xAxis: { type: "value" },
    yAxis: { type: "category", data: labels, axisLabel: { fontSize: 10 } },
    series: [
      {
        name: "职位",
        type: "bar",
        data: labels.map((label) => jobs.find((item) => item.name.endsWith(label))?.value || 0),
      },
      {
        name: "行业",
        type: "bar",
        data: labels.map((label) => industries.find((item) => item.name.replace("type_", "") === label)?.value || 0),
      },
    ],
  };
  return <ChartBox option={option} />;
}
