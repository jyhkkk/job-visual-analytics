import { useEffect, useRef } from "react";
import * as d3 from "d3";

function useD3(draw, deps) {
  const ref = useRef(null);
  useEffect(() => {
    if (!ref.current) return undefined;
    d3.select(ref.current).selectAll("*").remove();
    draw(ref.current);
    return undefined;
  }, deps);
  return ref;
}

function baseSvg(node) {
  const width = node.clientWidth || 320;
  const height = node.clientHeight || 220;
  return {
    width,
    height,
    svg: d3.select(node).append("svg").attr("width", width).attr("height", height),
  };
}

export function ScatterPlot({ data }) {
  const ref = useD3((node) => {
    const { width, height, svg } = baseSvg(node);
    const margin = { top: 18, right: 12, bottom: 22, left: 34 };
    const x = d3.scaleLinear().domain(d3.extent(data, (d) => d.x)).nice().range([margin.left, width - margin.right]);
    const y = d3.scaleLinear().domain(d3.extent(data, (d) => d.y)).nice().range([height - margin.bottom, margin.top]);
    const color = d3.scaleOrdinal().domain(["高薪管理型", "优薪技能型", "平薪新人型", "基薪普及型"]).range(["#0c665c", "#12866f", "#75bdc4", "#253b4a"]);
    svg.append("g").attr("transform", `translate(0,${height - margin.bottom})`).call(d3.axisBottom(x).ticks(5));
    svg.append("g").attr("transform", `translate(${margin.left},0)`).call(d3.axisLeft(y).ticks(5));
    svg
      .append("g")
      .selectAll("circle")
      .data(data)
      .join("circle")
      .attr("cx", (d) => x(d.x))
      .attr("cy", (d) => y(d.y))
      .attr("r", 2.4)
      .attr("fill", (d) => color(d.cluster))
      .attr("opacity", 0.72)
      .append("title")
      .text((d) => `${d.job_title}\n${d.cluster}\n薪资 ${Math.round(d.salary_ave)}`);
  }, [data]);
  return <div ref={ref} className="chart-canvas" />;
}

export function Heatmap({ matrix }) {
  const ref = useD3((node) => {
    const values = matrix.values || [];
    const ids = matrix.ids || [];
    const { width, height, svg } = baseSvg(node);
    const margin = { top: 18, right: 16, bottom: 34, left: 44 };
    const x = d3.scaleBand().domain(ids).range([margin.left, width - margin.right]).padding(0.02);
    const y = d3.scaleBand().domain(ids).range([margin.top, height - margin.bottom]).padding(0.02);
    const color = d3.scaleSequential(d3.interpolateYlGnBu).domain([-10, 10]);
    svg
      .selectAll("rect")
      .data(values)
      .join("rect")
      .attr("x", (d) => x(String(d.x).slice(-6)))
      .attr("y", (d) => y(String(d.y).slice(-6)))
      .attr("width", x.bandwidth())
      .attr("height", y.bandwidth())
      .attr("fill", (d) => color(d.value))
      .append("title")
      .text((d) => `${d.x} vs ${d.y}\n相似度 ${d.value}`);
  }, [matrix]);
  return <div ref={ref} className="chart-canvas" />;
}

export function BubbleChart({ data }) {
  const ref = useD3((node) => {
    const { width, height, svg } = baseSvg(node);
    const root = d3
      .pack()
      .size([width - 12, height - 12])
      .padding(8)(d3.hierarchy({ children: data }).sum((d) => d.value));
    const color = d3.scaleOrdinal(d3.schemeTableau10);
    svg
      .append("g")
      .attr("transform", "translate(6,6)")
      .selectAll("g")
      .data(root.leaves())
      .join("g")
      .attr("transform", (d) => `translate(${d.x},${d.y})`)
      .call((g) => {
        g.append("circle").attr("r", (d) => d.r).attr("fill", (d) => color(d.data.job)).attr("opacity", 0.42);
        g.append("text").attr("text-anchor", "middle").attr("dy", "-0.1em").attr("font-size", 10).text((d) => d.data.name);
        g.append("text").attr("text-anchor", "middle").attr("dy", "1.1em").attr("font-size", 10).text((d) => d.data.value);
        g.append("title").text((d) => `${d.data.job} ${d.data.name}: ${d.data.value}`);
      });
  }, [data]);
  return <div ref={ref} className="chart-canvas" />;
}

export function CityTreemap({ data }) {
  const ref = useD3((node) => {
    const { width, height, svg } = baseSvg(node);
    const root = d3
      .treemap()
      .size([width, height])
      .padding(2)(d3.hierarchy({ children: data }).sum((d) => d.total));
    const color = d3.scaleOrdinal().domain(["一线城市", "二线城市", "三线城市"]).range(["#24518a", "#5c82b4", "#9ed28f"]);
    svg
      .selectAll("g")
      .data(root.leaves())
      .join("g")
      .attr("transform", (d) => `translate(${d.x0},${d.y0})`)
      .call((g) => {
        g.append("rect")
          .attr("width", (d) => Math.max(0, d.x1 - d.x0))
          .attr("height", (d) => Math.max(0, d.y1 - d.y0))
          .attr("fill", (d) => color(d.data.cluster))
          .attr("stroke", "#ffffff");
        g.append("text").attr("x", 5).attr("y", 15).attr("font-size", 10).attr("fill", "#ffffff").text((d) => d.data.city);
        g.append("title").text((d) => `${d.data.city}\n${d.data.cluster}\n招聘 ${d.data.total}\n平均工资 ${Math.round(d.data.salary)}`);
      });
  }, [data]);
  return <div ref={ref} className="chart-canvas" />;
}

export function ParallelCoordinates({ data }) {
  const ref = useD3((node) => {
    const dimensions = ["salary", "education", "experience", "total"];
    const { width, height, svg } = baseSvg(node);
    const margin = { top: 20, right: 18, bottom: 18, left: 28 };
    const x = d3.scalePoint().domain(dimensions).range([margin.left, width - margin.right]);
    const scales = Object.fromEntries(dimensions.map((key) => [key, d3.scaleLinear().domain(d3.extent(data, (d) => d[key])).nice().range([height - margin.bottom, margin.top])]));
    const color = d3.scaleOrdinal().domain(["精英行业", "中坚行业", "朝阳行业", "小众行业"]).range(["#2c7fb8", "#7fcdbb", "#edf8b1", "#bdbdbd"]);
    const line = d3.line();
    svg
      .append("g")
      .selectAll("path")
      .data(data)
      .join("path")
      .attr("fill", "none")
      .attr("stroke", (d) => color(d.cluster))
      .attr("stroke-width", 1)
      .attr("opacity", 0.34)
      .attr("d", (d) => line(dimensions.map((key) => [x(key), scales[key](d[key])])));
    dimensions.forEach((key) => {
      svg.append("g").attr("transform", `translate(${x(key)},0)`).call(d3.axisLeft(scales[key]).ticks(4));
      svg.append("text").attr("x", x(key)).attr("y", 12).attr("text-anchor", "middle").attr("font-size", 10).text(key);
    });
  }, [data]);
  return <div ref={ref} className="chart-canvas" />;
}

export function EmergingJobs({ data }) {
  const ref = useD3((node) => {
    const { width, height, svg } = baseSvg(node);
    const rowHeight = height / Math.max(data.length, 1);
    const salary = d3.scaleLinear().domain([0, d3.max(data, (d) => d.average_median_salary) || 1]).range([0, width - 120]);
    const total = d3.scaleLinear().domain([0, d3.max(data, (d) => d.total) || 1]).range([0, width - 120]);
    const rows = svg.selectAll("g").data(data).join("g").attr("transform", (_d, i) => `translate(8,${i * rowHeight + 8})`);
    rows.append("text").attr("x", 0).attr("y", 12).attr("font-size", 11).attr("font-weight", 700).text((_d, i) => `第${i + 1}`);
    rows.append("rect").attr("x", 36).attr("y", 0).attr("height", 12).attr("width", (d) => salary(d.average_median_salary)).attr("fill", "#19a782").attr("rx", 2);
    rows.append("rect").attr("x", 36).attr("y", 18).attr("height", 12).attr("width", (d) => total(d.total)).attr("fill", "#1f78b4").attr("rx", 2);
    rows.append("text").attr("x", width - 76).attr("y", 11).attr("font-size", 10).text((d) => `${Math.round(d.average_median_salary)}元`);
    rows.append("text").attr("x", width - 76).attr("y", 29).attr("font-size", 10).text((d) => `${d.total}人`);
    rows.append("title").text((d) => `${d.job_title}\n评分 ${d.score}`);
  }, [data]);
  return <div ref={ref} className="chart-canvas" />;
}
