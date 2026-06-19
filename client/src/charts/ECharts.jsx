import { memo, useEffect, useMemo, useRef, useState } from "react";
import * as echarts from "echarts";

function useEChart(option, onEvents) {
  const ref = useRef(null);
  const chartRef = useRef(null);
  const onEventsRef = useRef(onEvents);

  // 初始化：只在挂载时执行一次，卸载时销毁
  useEffect(() => {
    if (!ref.current) return undefined;
    const chart = echarts.init(ref.current, null, { renderer: "canvas" });
    chartRef.current = chart;
    chart.setOption(option);
    if (onEventsRef.current) {
      Object.entries(onEventsRef.current).forEach(([eventName, handler]) => chart.on(eventName, handler));
    }
    const resize = () => chart.resize();
    window.addEventListener("resize", resize);
    return () => {
      window.removeEventListener("resize", resize);
      if (onEventsRef.current) {
        Object.entries(onEventsRef.current).forEach(([eventName, handler]) => chart.off(eventName, handler));
      }
      chart.dispose();
      chartRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 数据更新：option 变化时完整替换（notMerge:true），避免旧 series 残留
  useEffect(() => {
    if (!chartRef.current) return;
    chartRef.current.setOption(option, { notMerge: true });
    // option 是每次 render 新建的对象，这里依赖它是合理的
  }, [option]);

  // 事件更新：onEvents 变化时重新绑定
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return undefined;
    const prevEvents = onEventsRef.current;
    if (prevEvents) {
      Object.entries(prevEvents).forEach(([eventName, handler]) => chart.off(eventName, handler));
    }
    onEventsRef.current = onEvents;
    if (onEvents) {
      Object.entries(onEvents).forEach(([eventName, handler]) => chart.on(eventName, handler));
    }
    return undefined;
  }, [onEvents]);

  return ref;
}

function ChartBox({ option, onEvents }) {
  const ref = useEChart(option, onEvents);
  return <div ref={ref} className="chart-canvas" />;
}

export function RadarChart({ profiles }) {
  const pair = (profiles || []).filter(Boolean).slice(0, 2);
  const maxOf = (key, fallback) => Math.max(fallback, ...pair.map((item) => Number(item[key]) || 0)) * 1.12;
  const formatNumber = (value, digits = 0) => {
    const number = Number(value) || 0;
    return number.toLocaleString("zh-CN", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
  };
  const valueOf = (item) => [
    Number(item.total) || 0,
    Number(item.salary) || 0,
    Number(item.industries) || 0,
    Number(item.companies) || 1,
    Number(item.education) || 0,
    Number(item.experience) || 0,
    Number(item.cities) || 0,
  ];
  const indicators = [
    { name: "职位总数", max: maxOf("total", 100) },
    { name: "平均工资", max: maxOf("salary", 10000) },
    { name: "行业类别", max: maxOf("industries", 20) },
    { name: "企业总数", max: maxOf("companies", 20) },
    { name: "学历要求", max: 9 },
    { name: "经验要求", max: 9 },
    { name: "行政区域", max: maxOf("cities", 20) },
  ];
  const colors = ["#17699d", "#079d80"];
  const roleNames = ["控制台选中职位", "层级推荐职位"];
  const option = {
    color: colors,
    tooltip: {
      trigger: "item",
      appendToBody: true,
      confine: false,
      backgroundColor: "rgba(255,255,255,0.96)",
      borderColor: "#78bbb3",
      borderWidth: 1,
      textStyle: { color: "#425461", fontSize: 11 },
      extraCssText: "z-index: 999999; box-shadow: 0 8px 22px rgba(31,42,51,0.18); pointer-events: none;",
      formatter: (params) => {
        const item = params.data?.profile || {};
        return [
          `<strong>${item.job_title || params.name}</strong>`,
          `职位总数：${formatNumber(item.total)}`,
          `行政区域：${formatNumber(item.cities)}`,
          `经验要求：${formatNumber(item.experience, 2)}`,
          `学历要求：${formatNumber(item.education, 2)}`,
          `企业总数：${formatNumber(item.companies)}`,
          `行业类别：${formatNumber(item.industries)}`,
          `平均工资：${formatNumber(item.salary, 2)}`,
        ].join("<br/>");
      },
    },
    legend: {
      top: 4,
      left: 8,
      orient: "vertical",
      itemWidth: 8,
      itemHeight: 8,
      textStyle: { color: "#596c78", fontSize: 9 },
      data: pair.map((item, index) => item.roleLabel || roleNames[index]),
    },
    radar: {
      indicator: indicators,
      center: ["52%", "59%"],
      radius: "52%",
      startAngle: 90,
      splitNumber: 4,
      axisName: { color: "#9aa8b1", fontSize: 10 },
      axisLine: { lineStyle: { color: "#cbd6dd" } },
      splitLine: { lineStyle: { color: "#d9e2e7" } },
      splitArea: {
        areaStyle: {
          color: ["rgba(246,249,250,0.92)", "rgba(255,255,255,0.84)"],
        },
      },
    },
    series: [
      {
        name: "职位画像对比",
        type: "radar",
        symbol: "circle",
        symbolSize: 5,
        lineStyle: { width: 2.2 },
        areaStyle: { opacity: 0.12 },
        emphasis: { lineStyle: { width: 3 } },
        data: pair.map((item, index) => {
          const roleName = item.roleLabel || roleNames[index];
          return {
            name: roleName,
            value: valueOf(item),
            profile: item,
            lineStyle: { color: colors[index] },
            itemStyle: { color: colors[index] },
            areaStyle: { color: colors[index], opacity: 0.12 },
          };
        }),
      },
    ],
  };
  return <ChartBox option={option} />;
}

export function BoxplotChart({ boxes }) {
  const colors = ["#17699d", "#079d80"];
  const formatSalary = (value) => Math.round(Number(value) || 0).toLocaleString("zh-CN");
  const option = {
    color: colors,
    tooltip: {
      trigger: "item",
      appendToBody: true,
      extraCssText: "z-index: 9999;",
      backgroundColor: "rgba(255,255,255,0.96)",
      borderColor: "#78bbb3",
      borderWidth: 1,
      textStyle: { color: "#43515b", fontSize: 11 },
      formatter: (params) => {
        const values = params.data.rawValues || [];
        return [
          `${params.marker}${params.name}`,
          `min　${formatSalary(values[0])}`,
          `Q1　${formatSalary(values[1])}`,
          `median　${formatSalary(values[2])}`,
          `Q3　${formatSalary(values[3])}`,
          `max　${formatSalary(values[4])}`,
        ].join("<br/>");
      },
    },
    xAxis: {
      type: "category",
      data: boxes.map((item) => item.name),
      axisLabel: { fontSize: 11, color: "#6c7a87" }
    },
    yAxis: {
      type: "value",
      name: "薪资（K）",
      nameTextStyle: { fontSize: 11, color: "#6c7a87" },
      axisLabel: {
        formatter: (val) => `{fixed|${val}}`,
        rich: { fixed: { width: 24, align: "right", fontSize: 10 } }
      },
      splitLine: { lineStyle: { color: "#e5ebef" } },
    },
    grid: { left: 8, right: 10, top: 30, bottom: 20, containLabel: true },
    series: [
      {
        type: "boxplot",
        data: boxes.map((item, index) => ({
          name: item.name,
          value: item.values.map((value) => Number((Number(value || 0) / 1000).toFixed(2))),
          rawValues: item.values,
          itemStyle: { color: "transparent", borderColor: colors[index] },
        })),
      },
    ],
  };
  return <ChartBox option={option} />;
}

export const SalaryStackChart = memo(function SalaryStackChart({ patternSets, bins }) {
  const [dimension, setDimension] = useState("job");
  const [legendSelected, setLegendSelected] = useState({});
  const modeLabels = { city: "城市与薪资", job: "职业与薪资", industry: "行业与薪资" };
  const categoryOrders = {
    city: ["中心城市", "大城市", "中小型城市"],
    job: ["高收入高级职业", "中等收入专业职业", "中高收入多元职业", "多样化职业", "低收入基础职业"],
    industry: ["精英行业", "中坚行业", "朝阳行业", "小众行业"],
  };
  const colorSets = {
    city: ["#2e76ad", "#59b0dc", "#16aa91"],
    job: ["#2e76ad", "#59b0dc", "#24bea7", "#0d8068", "#b8c4e4"],
    industry: ["#2e76ad", "#59b0dc", "#24bea7", "#0d8068"],
  };
  const patterns = patternSets?.[dimension] || [];
  const allCategories = useMemo(() => {
    const present = new Set(patterns.map((item) => item.category));
    const ordered = (categoryOrders[dimension] || []).filter((category) => present.has(category));
    const rest = [...present].filter((category) => !ordered.includes(category));
    return [...ordered, ...rest];
  }, [dimension, patterns]);
  const displayBins = useMemo(() => (bins || []).slice().reverse(), [bins]);
  const series = allCategories.map((category) => ({
    name: category,
    type: "bar",
    stack: "salaryPattern",
    barMaxWidth: 28,
    emphasis: { focus: "series" },
    label: {
      show: true,
      position: "inside",
      color: "#ffffff",
      fontSize: 9,
      formatter: (params) => (Number(params.value) >= 10 ? Number(params.value).toLocaleString("zh-CN") : ""),
    },
    data: displayBins.map((bin) => {
      const match = patterns.find((item) => item.category === category && item.salary_bin === bin);
      return {
        value: match ? match.value : 0,
        category,
        salaryBin: bin,
      };
    }),
  }));
  const option = {
    color: colorSets[dimension],
    tooltip: {
      trigger: "axis",
      axisPointer: { type: "shadow" },
      appendToBody: true,
      confine: false,
      backgroundColor: "rgba(255,255,255,0.97)",
      borderColor: "#d8e1e7",
      borderWidth: 1,
      textStyle: { color: "#43515b", fontSize: 12 },
      extraCssText: "z-index: 999999; box-shadow: 0 8px 22px rgba(31,42,51,0.2); pointer-events: none;",
      formatter: (items) => {
        const total = items.reduce((sum, item) => sum + Number(item.value || 0), 0);
        return [
          `<strong>${items[0]?.axisValue || ""}</strong>`,
          ...items
            .filter((item) => Number(item.value || 0) > 0)
            .map((item) => `${item.marker}${item.seriesName}: ${Number(item.value).toLocaleString("zh-CN")}`),
          `总数: ${total.toLocaleString("zh-CN")}`,
        ].join("<br/>");
      },
    },
    legend: {
      top: 2,
      left: 8,
      selected: legendSelected,
      textStyle: { fontSize: 10 },
      itemWidth: 10,
      itemHeight: 10,
    },
    grid: { left: 10, right: 16, top: 46, bottom: 16, containLabel: true },
    xAxis: {
      type: "value",
      name: "招聘数",
      nameTextStyle: { fontSize: 10 },
      axisLabel: { fontSize: 10 },
      splitLine: { lineStyle: { color: "#e5edf2" } },
    },
    yAxis: {
      type: "category",
      data: displayBins,
      inverse: true,
      axisLabel: { fontSize: 10 },
      axisTick: { show: false },
    },
    series,
  };
  const events = useMemo(
    () => ({
      legendselectchanged: (params) => setLegendSelected(params.selected || {}),
    }),
    [],
  );
  return (
    <div className="salary-pattern-shell">
      <div className="salary-pattern-toolbar">
        <select
          value={dimension}
          onChange={(event) => {
            setDimension(event.target.value);
            setLegendSelected({});
          }}
        >
          {Object.entries(modeLabels).map(([key, label]) => (
            <option key={key} value={key}>{label}</option>
          ))}
        </select>
      </div>
      <ChartBox option={option} onEvents={events} />
    </div>
  );
});

export const DonutRings = memo(function DonutRings({ rows }) {
  const [startIndex, setStartIndex] = useState(0);
  const VISIBLE = 3;
  const modeOrder = ["x-xK", "x-xK*N薪", "x-x元/时", "x-x元/天", "x-x元/月", "x-x元/周"];
  const allModes = modeOrder.filter((mode) => rows.some((item) => item.mode === mode));
  const visibleModes = allModes.slice(startIndex, startIndex + VISIBLE);
  const canPrev = startIndex > 0;
  const canNext = startIndex + VISIBLE < allModes.length;
  const centers = [
    ["16.67%", "60%"],
    ["50%", "60%"],
    ["83.33%", "60%"],
  ];
  const ringMap = [
    ["薪资范围", ["10%", "19%"]],
    ["学历要求", ["23%", "32%"]],
    ["经验要求", ["36%", "47%"]],
  ];
  const ringColors = {
    薪资范围: ["#2387bd", "#42a1cf", "#77bddd", "#b9d7ee", "#dcebf6"],
    学历要求: ["#57ba67", "#88c563", "#c0c960", "#e5c24e", "#ead681", "#b6ba63", "#8d964a", "#d8df9b", "#edf3c8", "#f5e4a8"],
    经验要求: ["#0e806a", "#16a389", "#28bea4", "#63cfb5", "#9adfce", "#c9eee6", "#0f6d60", "#5a9f8c", "#b8dfd6"],
  };
  const displayMode = (mode) =>
    mode.replace("x-xK*N薪", "x-xK·x薪").replace("x-x元/", "x元/");
  const shortName = (name) => String(name).replace("0.39k-5k", "0.39k~5k").replace(/-/g, "~");
  const series = visibleModes.flatMap((mode, index) =>
    ringMap.map(([ring, radius]) => {
      const data = rows
        .filter((item) => item.mode === mode && item.ring === ring)
        .map((item, dataIndex) => ({
          ...item,
          name: shortName(item.name),
          rawName: item.name,
          itemStyle: {
            color: ringColors[ring][dataIndex % ringColors[ring].length],
            borderColor: "#ffffff",
            borderWidth: 1,
          },
        }));
      return {
        name: `${mode}-${ring}`,
        type: "pie",
        center: centers[index],
        radius,
        clockwise: true,
        startAngle: 90,
        minAngle: 2,
        avoidLabelOverlap: false,
        label: { show: false },
        labelLine: { show: false },
        emphasis: {
          scale: true,
          scaleSize: 3,
          itemStyle: { shadowBlur: 10, shadowColor: "rgba(54, 83, 98, 0.28)" },
        },
        data,
      };
    }),
  );
  const option = {
    tooltip: {
      trigger: "item",
      appendToBody: true,
      confine: false,
      backgroundColor: "rgba(255,255,255,0.98)",
      borderColor: "#d5e1e8",
      borderWidth: 1,
      textStyle: { color: "#3c4d58", fontSize: 12 },
      extraCssText: "z-index: 999999; box-shadow: 0 8px 22px rgba(31,42,51,0.18); pointer-events: none;",
      formatter: (params) =>
        [
          `<strong>${displayMode(params.data.mode)}</strong>`,
          `${params.marker}${params.data.ring}: ${params.data.rawName}`,
          `招聘数: ${Number(params.data.count || 0).toLocaleString("zh-CN")}`,
          `占比: ${Number(params.data.value || 0).toFixed(2)}%`,
        ].join("<br/>"),
    },
    title: visibleModes.map((mode, index) => ({
      text: displayMode(mode),
      left: centers[index][0],
      top: "88%",
      textAlign: "center",
      textStyle: { fontSize: 10, color: "#40525e", fontWeight: 600 },
    })),
    graphic: [
      {
        type: "text",
        left: "center",
        top: 6,
        style: {
          text: "环形图从内到外分别代表薪资范围、教育要求和经验要求，环形长度代表具备该特征的招聘数占比",
          fill: "#7b8e99",
          fontSize: 10,
          textAlign: "center",
        },
      },
    ],
    series,
  };
  return (
    <div className="donut-rings-shell">
      <div className="donut-rings-nav">
        <button
          className="donut-nav-btn"
          type="button"
          disabled={!canPrev}
          aria-label="上一组"
          onClick={() => setStartIndex((i) => Math.max(0, i - 1))}
        >
          ‹
        </button>
        <span className="donut-nav-label">
          {startIndex + 1}–{Math.min(startIndex + VISIBLE, allModes.length)} / {allModes.length}
        </span>
        <button
          className="donut-nav-btn"
          type="button"
          disabled={!canNext}
          aria-label="下一组"
          onClick={() => setStartIndex((i) => Math.min(allModes.length - VISIBLE, i + 1))}
        >
          ›
        </button>
      </div>
      <ChartBox option={option} />
    </div>
  );
});


export function CityFeatureBars({ cityFeatures }) {
  const jobs = (cityFeatures?.jobs || []).slice(0, 10);
  const industries = (cityFeatures?.industries || []).slice(0, 10);
  const rowCount = Math.max(10, jobs.length, industries.length);
  const labels = Array.from({ length: rowCount }, (_, index) => `${index + 1}`);
  const formatName = (name = "") => String(name).replace(/^type_/, "").slice(-12);
  const maxJob = Math.max(10, ...jobs.map((item) => Number(item.value) || 0));
  const maxIndustry = Math.max(10, ...industries.map((item) => Number(item.value) || 0));
  const formatAxis = (value) => {
    const number = Number(value) || 0;
    if (Math.abs(number) >= 1000) return `${Math.round(number / 100) / 10}k`;
    return `${Math.round(number)}`;
  };
  const jobAxisMax = Math.ceil((maxJob * 1.12) / 50) * 50;
  const industryAxisMax = Math.ceil((maxIndustry * 1.08) / 500) * 500;
  const option = {
    color: ["#17a085", "#1f77b4"],
    tooltip: {
      trigger: "item",
      appendToBody: true,
      extraCssText: "z-index:999999;box-shadow:0 8px 22px rgba(30,55,70,.18);border:1px solid #b8d7de;",
      formatter: (params) => {
        const item = params.data?.raw;
        if (!item) return "";
        return [
          `<strong>${params.seriesName}</strong>`,
          `${params.seriesName}：${formatName(item.name)}`,
          `招聘数：${Number(item.value || 0).toLocaleString("zh-CN")}`,
          cityFeatures?.city ? `行政区域：${cityFeatures.city}` : "",
        ]
          .filter(Boolean)
          .join("<br/>");
      },
    },
    legend: {
      top: 0,
      left: "center",
      itemWidth: 12,
      itemHeight: 12,
      textStyle: { color: "#536b78", fontSize: 11 },
      selectedMode: true,
    },
    grid: { left: 22, right: 12, top: 54, bottom: 26, containLabel: false },
    xAxis: [
      {
        type: "value",
        position: "top",
        min: 0,
        max: jobAxisMax,
        splitNumber: 3,
        axisLabel: { color: "#7a8992", fontSize: 9, formatter: formatAxis, hideOverlap: true },
        axisLine: { lineStyle: { color: "#cad8df" } },
        axisTick: { show: false },
        splitLine: { lineStyle: { color: "#edf3f6" } },
      },
      {
        type: "value",
        position: "bottom",
        min: 0,
        max: industryAxisMax,
        splitNumber: 3,
        axisLabel: { color: "#7a8992", fontSize: 9, formatter: formatAxis, hideOverlap: true },
        axisLine: { lineStyle: { color: "#cad8df" } },
        axisTick: { show: false },
        splitLine: { show: false },
      },
    ],
    yAxis: {
      type: "category",
      data: labels,
      inverse: true,
      axisLabel: { show: false },
      axisLine: { lineStyle: { color: "#899ca6" } },
      axisTick: { show: false },
    },
    graphic: [
      {
        type: "text",
        left: "center",
        top: 28,
        style: {
          text: `${cityFeatures?.city ? `区域: ${cityFeatures.city}  ` : ""}上轴: 职位招聘数  下轴: 行业招聘数`,
          fill: "#8a9aa3",
          fontSize: 9,
        },
      },
    ],
    series: [
      {
        name: "职位",
        type: "bar",
        xAxisIndex: 0,
        yAxisIndex: 0,
        barWidth: 8,
        barGap: "18%",
        itemStyle: { borderRadius: [0, 3, 3, 0] },
        emphasis: { focus: "series" },
        data: labels.map((_, index) => {
          const item = jobs[index];
          return { value: item?.value || 0, raw: item };
        }),
      },
      {
        name: "行业",
        type: "bar",
        xAxisIndex: 1,
        yAxisIndex: 0,
        barWidth: 8,
        itemStyle: { borderRadius: [0, 3, 3, 0] },
        emphasis: { focus: "series" },
        data: labels.map((_, index) => {
          const item = industries[index];
          return { value: item?.value || 0, raw: item };
        }),
      },
    ],
  };
  return <ChartBox option={option} />;
}
