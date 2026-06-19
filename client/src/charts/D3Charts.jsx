import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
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

function useClearHoverOutside(ref, setHovered, enabled) {
  useEffect(() => {
    if (!enabled) return undefined;
    const clearIfOutside = (event) => {
      const node = ref.current;
      if (!node) return;
      const rect = node.getBoundingClientRect();
      const outside = event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
      if (outside) setHovered(null);
    };
    const clear = () => setHovered(null);
    window.addEventListener("mousemove", clearIfOutside, true);
    window.addEventListener("pointermove", clearIfOutside, true);
    window.addEventListener("scroll", clear, true);
    window.addEventListener("blur", clear, true);
    return () => {
      window.removeEventListener("mousemove", clearIfOutside, true);
      window.removeEventListener("pointermove", clearIfOutside, true);
      window.removeEventListener("scroll", clear, true);
      window.removeEventListener("blur", clear, true);
    };
  }, [enabled, ref, setHovered]);
}

export function ScatterPlot({ data, selectedIds = [], focusIds = [], onSelectionChange }) {
  const clusters = ["优薪技能型", "基薪普及型", "平薪新人型", "高薪管理型"];
  const colors = {
    优薪技能型: "#0b5d66",
    基薪普及型: "#253b4a",
    平薪新人型: "#7cc7c9",
    高薪管理型: "#00872d",
  };
  const [hiddenClusters, setHiddenClusters] = useState([]);
  const [hovered, setHovered] = useState(null);
  const [resetVersion, setResetVersion] = useState(0);
  const [lassoEnabled, setLassoEnabled] = useState(false);
  const [lassoRegions, setLassoRegions] = useState([]);
  const tooltipRef = useRef(null);
  const shellRef = useRef(null);
  const transformRef = useRef(d3.zoomIdentity);

  const visibleData = useMemo(
    () => data.filter((item) => !hiddenClusters.includes(item.cluster)),
    [data, hiddenClusters],
  );

  const ref = useD3((node) => {
    const { width, height, svg } = baseSvg(node);
    const margin = { top: 42, right: 18, bottom: 34, left: 46 };
    const plotWidth = width - margin.left - margin.right;
    const plotHeight = height - margin.top - margin.bottom;
    const x = d3.scaleLinear().domain(d3.extent(data, (d) => d.x)).nice().range([margin.left, width - margin.right]);
    const y = d3.scaleLinear().domain(d3.extent(data, (d) => d.y)).nice().range([height - margin.bottom, margin.top]);
    const xAxis = svg.append("g").attr("transform", `translate(0,${height - margin.bottom})`);
    const yAxis = svg.append("g").attr("transform", `translate(${margin.left},0)`);
    const plot = svg.append("g");
    const clipId = `scatter-clip-${resetVersion}`;
    let currentTransform = transformRef.current;
    let activeLasso = [];

    svg
      .append("defs")
      .append("clipPath")
      .attr("id", clipId)
      .append("rect")
      .attr("x", margin.left)
      .attr("y", margin.top)
      .attr("width", plotWidth)
      .attr("height", plotHeight);

    const lassoLayer = plot.append("g").attr("clip-path", `url(#${clipId})`);
    const pointLayer = plot.append("g").attr("clip-path", `url(#${clipId})`);
    const activeLassoLayer = svg.append("g").attr("class", "scatter-lasso-active");
    const interactionLayer = svg
      .append("rect")
      .attr("class", "scatter-lasso-hitarea")
      .attr("x", margin.left)
      .attr("y", margin.top)
      .attr("width", plotWidth)
      .attr("height", plotHeight)
      .style("display", lassoEnabled ? null : "none");

    const drawAxes = (transform = d3.zoomIdentity) => {
      xAxis.call(d3.axisBottom(transform.rescaleX(x)).ticks(5).tickSizeOuter(0));
      yAxis.call(d3.axisLeft(transform.rescaleY(y)).ticks(5).tickSizeOuter(0));
      xAxis.selectAll("text").attr("font-size", 10).attr("fill", "#647987");
      yAxis.selectAll("text").attr("font-size", 10).attr("fill", "#647987");
      xAxis.selectAll("line,path").attr("stroke", "#cad5dd");
      yAxis.selectAll("line,path").attr("stroke", "#cad5dd");
    };

    const tooltip = d3.select(tooltipRef.current);
    const shell = shellRef.current;

    const updateTooltipPosition = (event) => {
      if (!shell) return;
      const bounds = shell.getBoundingClientRect();
      const left = event.clientX - bounds.left + 12;
      const top = event.clientY - bounds.top + 12;
      tooltip.style("left", `${left}px`).style("top", `${top}px`);
    };

    const renderPoints = () => {
      const selectedSet = new Set(selectedIds);
      const focusSet = new Set(focusIds);
      pointLayer
        .selectAll("circle")
        .data(visibleData, (d) => d.job_title)
        .join("circle")
        .attr("cx", (d) => x(d.x))
        .attr("cy", (d) => y(d.y))
        .attr("r", (d) => (selectedSet.has(d.job_title) ? 4.2 : 2.4))
        .attr("fill", (d) => colors[d.cluster] || "#3e6d8c")
        .attr("stroke", (d) => (selectedSet.has(d.job_title) ? "#101820" : "none"))
        .attr("stroke-width", (d) => (selectedSet.has(d.job_title) ? 1 : 0))
        .attr("opacity", (d) => (selectedSet.size && !selectedSet.has(d.job_title) ? 0.14 : 0.88))
        .on("mouseenter", (event, datum) => {
          setHovered(datum);
          tooltip.classed("visible", true);
          updateTooltipPosition(event);
        })
        .on("mousemove", (event) => {
          updateTooltipPosition(event);
        })
        .on("mouseleave", () => {
          setHovered(null);
          tooltip.classed("visible", false);
        });

      const focusBoxes = visibleData.filter((item) => focusSet.has(item.job_title));
      pointLayer
        .selectAll("rect.case-focus-box")
        .data(focusBoxes, (d) => d.job_title)
        .join("rect")
        .attr("class", "case-focus-box")
        .attr("x", (d) => x(d.x) - 11)
        .attr("y", (d) => y(d.y) - 11)
        .attr("width", 22)
        .attr("height", 22)
        .attr("fill", "none")
        .attr("stroke", "#ff2d2d")
        .attr("stroke-width", 1.6)
        .attr("pointer-events", "none");
    };

    const line = d3.line();
    const clampPoint = (point) => [
      Math.max(margin.left, Math.min(width - margin.right, point[0])),
      Math.max(margin.top, Math.min(height - margin.bottom, point[1])),
    ];
    const toDataPoint = ([px, py]) => [x.invert(currentTransform.invertX(px)), y.invert(currentTransform.invertY(py))];
    const regionPath = (region) => {
      const points = region.map(([dataX, dataY]) => [x(dataX), y(dataY)]);
      return points.length ? `${line(points)}Z` : "";
    };

    lassoLayer
      .selectAll("path")
      .data(lassoRegions)
      .join("path")
      .attr("class", "scatter-lasso-region")
      .attr("d", regionPath);

    const zoom = d3
      .zoom()
      .scaleExtent([0.8, 12])
      .filter((event) => {
        if (lassoEnabled) return event.type === "wheel";
        return !event.button || event.type === "wheel";
      })
      .translateExtent([
        [margin.left, margin.top],
        [width - margin.right, height - margin.bottom],
      ])
      .extent([
        [margin.left, margin.top],
        [width - margin.right, height - margin.bottom],
      ])
      .on("zoom", (event) => {
        currentTransform = event.transform;
        transformRef.current = currentTransform;
        lassoLayer.attr("transform", currentTransform.toString());
        pointLayer.attr("transform", currentTransform.toString());
        drawAxes(currentTransform);
      });

    const lassoDrag = d3
      .drag()
      .on("start", (event) => {
        activeLasso = [clampPoint(d3.pointer(event, svg.node()))];
        activeLassoLayer
          .selectAll("path")
          .data([activeLasso])
          .join("path")
          .attr("class", "scatter-lasso-drawing")
          .attr("d", line(activeLasso));
      })
      .on("drag", (event) => {
        activeLasso.push(clampPoint(d3.pointer(event, svg.node())));
        activeLassoLayer.selectAll("path").attr("d", line(activeLasso));
      })
      .on("end", () => {
        if (activeLasso.length < 3 || Math.abs(d3.polygonArea(activeLasso)) < 16) {
          activeLassoLayer.selectAll("path").remove();
          activeLasso = [];
          return;
        }
        const picked = visibleData
          .filter((item) => d3.polygonContains(activeLasso, [currentTransform.applyX(x(item.x)), currentTransform.applyY(y(item.y))]))
          .map((item) => item.job_title);
        if (picked.length) {
          const nextSelection = Array.from(new Set([...selectedIds, ...picked]));
          onSelectionChange?.(nextSelection);
          setLassoRegions((regions) => [...regions, activeLasso.map(toDataPoint)]);
        }
        activeLassoLayer.selectAll("path").remove();
        activeLasso = [];
      });

    interactionLayer.call(lassoDrag);
    drawAxes(currentTransform);
    renderPoints();
    svg.call(zoom).on("dblclick.zoom", null);
    if (currentTransform !== d3.zoomIdentity) {
      lassoLayer.attr("transform", currentTransform.toString());
      pointLayer.attr("transform", currentTransform.toString());
      svg.call(zoom.transform, currentTransform);
    }
  }, [data, visibleData, selectedIds, focusIds, lassoRegions, resetVersion, lassoEnabled]);

  const toggleCluster = (cluster) => {
    onSelectionChange?.([]);
    setLassoRegions([]);
    setHiddenClusters((current) =>
      current.includes(cluster) ? current.filter((item) => item !== cluster) : [...current, cluster],
    );
  };

  return (
    <div ref={shellRef} className="scatter-shell">
      <div className="scatter-toolbar compact">
        <div className="scatter-legend">
          {clusters.map((cluster) => (
            <button
              key={cluster}
              type="button"
              className={`scatter-legend-item compact ${hiddenClusters.includes(cluster) ? "muted" : ""}`}
              onClick={() => toggleCluster(cluster)}
            >
              <span className="scatter-legend-dot" style={{ backgroundColor: colors[cluster] }} />
              {cluster}
            </button>
          ))}
        </div>
        <div className="scatter-actions">
          <button
            type="button"
            className={`scatter-action-button compact ${lassoEnabled ? "active" : ""}`}
            onClick={() => setLassoEnabled((value) => !value)}
            title="切换索套圈选"
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M16 8a6 6 0 1 1-12 0 6 6 0 0 1 12 0z" strokeDasharray="4 3"></path>
              <path d="M14 14l5 5"></path>
              <circle cx="14" cy="14" r="2" fill="currentColor"></circle>
            </svg>
          </button>
          <button
            type="button"
            className="scatter-action-button compact"
            onClick={() => {
              transformRef.current = d3.zoomIdentity;
              setLassoEnabled(false);
              setLassoRegions([]);
              onSelectionChange?.([]);
              setResetVersion((value) => value + 1);
            }}
            title="重置视图"
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"></path>
              <path d="M3 3v5h5"></path>
            </svg>
          </button>
        </div>
      </div>
      <div ref={ref} className="chart-canvas scatter-canvas" />
      <div ref={tooltipRef} className={`scatter-tooltip ${hovered ? "visible" : ""}`}>
        {hovered ? (
          <>
            <strong>{hovered.job_title.slice(-10)}</strong>
            <span>{hovered.cluster}</span>
            <span>平均工资 {Math.round(hovered.salary_ave)} 元</span>
            <span>城市数量 {hovered.city_num}</span>
            <span>招聘总数 {hovered.total}</span>
          </>
        ) : null}
      </div>
      <div className="scatter-status">
        {selectedIds.length ? `已圈选 ${selectedIds.length}` : lassoEnabled ? "索套中" : ""}
      </div>
    </div>
  );
}

export function Heatmap({ matrix, onPickPair, selectedPair }) {
  const [hovered, setHovered] = useState(null);
  const tooltipRef = useRef(null);
  const shellRef = useRef(null);
  const pickPairRef = useRef(onPickPair);

  useEffect(() => {
    pickPairRef.current = onPickPair;
  }, [onPickPair]);

  const ref = useD3((node) => {
    const values = matrix.values || [];
    const ids = matrix.ids || [];
    const { width, height, svg } = baseSvg(node);
    const top = 22;
    const bottom = 28;
    const sideRailWidth = 14;
    const railGap = 8;
    const legendGap = 12;
    const legendWidth = 26;
    const availableWidth = width - sideRailWidth - railGap - legendGap - legendWidth;
    const plotSize = Math.max(80, Math.min(availableWidth, height - top - bottom));
    const plotWidth = plotSize;
    const plotHeight = plotSize;
    const groupWidth = sideRailWidth + railGap + plotWidth + legendGap + legendWidth;
    const groupLeft = Math.max(4, (width - groupWidth) / 2);
    const verticalRailX = groupLeft + sideRailWidth / 2;
    const plotX = groupLeft + sideRailWidth + railGap;
    const plotY = top;
    const legendX = plotX + plotWidth + legendGap;
    const horizontalRailY = plotY + plotHeight + 12;
    const x = d3.scaleBand().domain(ids).range([0, plotWidth]).padding(0.01);
    const y = d3.scaleBand().domain(ids).range([0, plotHeight]).padding(0.01);
    const extent = matrix.extent || d3.extent(values, (d) => d.value) || [-10, 10];
    const color = d3.scaleSequential(d3.interpolateYlGnBu).domain(extent);
    const clipId = `heatmap-clip-${ids.length}-${matrix.source}`;
    const tooltip = d3.select(tooltipRef.current);
    const shell = shellRef.current;
    const defaultWindow = 0.72;
    const viewState = {
      x0: 0,
      x1: Math.max(18, plotWidth * defaultWindow),
      y0: 0,
      y1: Math.max(18, plotWidth * defaultWindow),
    };
    let activePair = selectedPair;
    let syncingBrushes = false;

    svg
      .append("defs")
      .append("clipPath")
      .attr("id", clipId)
      .append("rect")
      .attr("x", 0)
      .attr("y", 0)
      .attr("width", plotWidth)
      .attr("height", plotHeight);

    const viewport = svg.append("g").attr("transform", `translate(${plotX},${plotY})`).attr("clip-path", `url(#${clipId})`);
    const content = viewport.append("g");
    const selectionLayer = viewport.append("g").attr("class", "heatmap-selection-layer");
    const cells = content
      .append("g")
      .selectAll("rect")
      .data(values)
      .join("rect")
      .attr("class", "heatmap-cell")
      .attr("x", (d) => x(d.x))
      .attr("y", (d) => y(d.y))
      .attr("width", x.bandwidth())
      .attr("height", y.bandwidth())
      .attr("fill", (d) => color(d.value))
      .attr("stroke", "rgba(255,255,255,0.16)")
      .attr("stroke-width", 0.2)
      .attr("pointer-events", "all")
      .on("mouseenter", (event, datum) => {
        setHovered(datum);
        tooltip.classed("visible", true);
        if (shell) {
          const bounds = shell.getBoundingClientRect();
          tooltip.style("left", `${event.clientX - bounds.left + 12}px`).style("top", `${event.clientY - bounds.top + 12}px`);
        }
      })
      .on("mousemove", (event) => {
        if (!shell) return;
        const bounds = shell.getBoundingClientRect();
        tooltip.style("left", `${event.clientX - bounds.left + 12}px`).style("top", `${event.clientY - bounds.top + 12}px`);
      })
      .on("mouseleave", () => {
        setHovered(null);
        tooltip.classed("visible", false);
      })
      .on("click", (event, datum) => {
        event.stopPropagation();
        pickPairRef.current?.([datum.x, datum.y]);
      });

    const boundaries = [];
    (matrix.clusters || []).forEach((cluster, index, clusters) => {
      if (index > 0 && cluster !== clusters[index - 1]) boundaries.push(index);
    });
    content
      .append("g")
      .selectAll("line.cluster-boundary-x")
      .data(boundaries)
      .join("line")
      .attr("class", "cluster-boundary-x")
      .attr("x1", (index) => x(ids[index]) || 0)
      .attr("x2", (index) => x(ids[index]) || 0)
      .attr("y1", 0)
      .attr("y2", plotHeight)
      .attr("stroke", "rgba(255,255,255,0.55)")
      .attr("stroke-width", 1.6);
    content
      .append("g")
      .selectAll("line.cluster-boundary-y")
      .data(boundaries)
      .join("line")
      .attr("class", "cluster-boundary-y")
      .attr("x1", 0)
      .attr("x2", plotWidth)
      .attr("y1", (index) => y(ids[index]) || 0)
      .attr("y2", (index) => y(ids[index]) || 0)
      .attr("stroke", "rgba(255,255,255,0.55)")
      .attr("stroke-width", 1.6);

    const updateSelection = (pair = activePair) => {
      activePair = pair;
      if (!pair || pair.length < 2) {
        selectionLayer.selectAll("rect").remove();
        return;
      }
      const keys = [
        { xId: pair[0], yId: pair[1] },
        { xId: pair[1], yId: pair[0] },
      ];
      const viewWidth = Math.max(8, viewState.x1 - viewState.x0);
      const viewHeight = Math.max(8, viewState.y1 - viewState.y0);
      const scaleX = plotWidth / viewWidth;
      const scaleY = plotHeight / viewHeight;
      selectionLayer
        .selectAll("rect")
        .data(keys, (d) => `${d.xId}::${d.yId}`)
        .join("rect")
        .attr("x", (d) => ((x(d.xId) ?? -9999) - viewState.x0) * scaleX)
        .attr("y", (d) => ((y(d.yId) ?? -9999) - viewState.y0) * scaleY)
        .attr("width", x.bandwidth() * scaleX)
        .attr("height", y.bandwidth() * scaleY)
        .attr("fill", "none")
        .attr("stroke", "#f6c343")
        .attr("stroke-width", 1.4)
        .attr("pointer-events", "none");
    };

    const applyView = () => {
      const viewWidth = Math.max(8, viewState.x1 - viewState.x0);
      const viewHeight = Math.max(8, viewState.y1 - viewState.y0);
      const scaleX = plotWidth / viewWidth;
      const scaleY = plotHeight / viewHeight;
      content.attr("transform", `translate(${-viewState.x0 * scaleX},${-viewState.y0 * scaleY}) scale(${scaleX},${scaleY})`);
      updateSelection(activePair);
    };
    const clampWindow = (start, size, maxSize) => {
      const safeSize = Math.max(18, Math.min(maxSize, size));
      const safeStart = Math.max(0, Math.min(maxSize - safeSize, start));
      return [safeStart, safeStart + safeSize];
    };
    node.__heatmapUpdateSelection = updateSelection;

    svg
      .append("line")
      .attr("class", "heatmap-brush-track")
      .attr("x1", verticalRailX)
      .attr("x2", verticalRailX)
      .attr("y1", plotY)
      .attr("y2", plotY + plotHeight)
      .attr("stroke", "#edf4f8")
      .attr("stroke-width", 9)
      .attr("stroke-linecap", "round");
    svg
      .append("line")
      .attr("class", "heatmap-brush-track")
      .attr("x1", plotX)
      .attr("x2", plotX + plotWidth)
      .attr("y1", horizontalRailY)
      .attr("y2", horizontalRailY)
      .attr("stroke", "#edf4f8")
      .attr("stroke-width", 9)
      .attr("stroke-linecap", "round");

    const horizontalBrush = d3
      .brushX()
      .extent([
        [0, -6],
        [plotWidth, 6],
      ])
      .on("brush end", (event) => {
        if (!event.selection || syncingBrushes) return;
        const previousYCenter = (viewState.y0 + viewState.y1) / 2;
        [viewState.x0, viewState.x1] = event.selection;
        const windowSize = viewState.x1 - viewState.x0;
        [viewState.y0, viewState.y1] = clampWindow(previousYCenter - windowSize / 2, windowSize, plotHeight);
        syncingBrushes = true;
        verticalBrushGroup.call(verticalBrush.move, [viewState.y0, viewState.y1]);
        syncingBrushes = false;
        applyView();
      });
    const verticalBrush = d3
      .brushY()
      .extent([
        [-6, 0],
        [6, plotHeight],
      ])
      .on("brush end", (event) => {
        if (!event.selection || syncingBrushes) return;
        const previousXCenter = (viewState.x0 + viewState.x1) / 2;
        [viewState.y0, viewState.y1] = event.selection;
        const windowSize = viewState.y1 - viewState.y0;
        [viewState.x0, viewState.x1] = clampWindow(previousXCenter - windowSize / 2, windowSize, plotWidth);
        syncingBrushes = true;
        horizontalBrushGroup.call(horizontalBrush.move, [viewState.x0, viewState.x1]);
        syncingBrushes = false;
        applyView();
      });

    const horizontalBrushGroup = svg.append("g").attr("class", "heatmap-brush heatmap-brush-x").attr("transform", `translate(${plotX},${horizontalRailY})`).call(horizontalBrush);
    const verticalBrushGroup = svg.append("g").attr("class", "heatmap-brush heatmap-brush-y").attr("transform", `translate(${verticalRailX},${plotY})`).call(verticalBrush);
    horizontalBrushGroup.on("click mousedown mouseup", (event) => event.stopPropagation());
    verticalBrushGroup.on("click mousedown mouseup", (event) => event.stopPropagation());
    horizontalBrushGroup.call(horizontalBrush.move, [viewState.x0, viewState.x1]);
    verticalBrushGroup.call(verticalBrush.move, [viewState.y0, viewState.y1]);
    svg.selectAll(".heatmap-brush .overlay").attr("cursor", "pointer");
    svg.selectAll(".heatmap-brush .selection").attr("fill", "#78b6ce").attr("fill-opacity", 0.32).attr("stroke", "#477e94").attr("stroke-width", 1);
    svg.selectAll(".heatmap-brush .handle").attr("fill", "#ffffff").attr("stroke", "#526f80").attr("stroke-width", 1);
    svg.selectAll(".heatmap-brush-x .handle").attr("height", 14).attr("y", -7);
    svg.selectAll(".heatmap-brush-y .handle").attr("width", 14).attr("x", -7);
    svg.selectAll(".heatmap-brush .selection").attr("cursor", "move");

    svg.on("click.pick", (event) => {
      const [px, py] = d3.pointer(event, svg.node());
      const viewWidth = Math.max(8, viewState.x1 - viewState.x0);
      const viewHeight = Math.max(8, viewState.y1 - viewState.y0);
      const localX = viewState.x0 + ((px - plotX) / plotWidth) * viewWidth;
      const localY = viewState.y0 + ((py - plotY) / plotHeight) * viewHeight;
      if (localX < 0 || localX > plotWidth || localY < 0 || localY > plotHeight) return;
      const column = Math.max(0, Math.min(ids.length - 1, Math.floor((localX / plotWidth) * ids.length)));
      const row = Math.max(0, Math.min(ids.length - 1, Math.floor((localY / plotHeight) * ids.length)));
      pickPairRef.current?.([ids[column], ids[row]]);
    });
    applyView();

    const gradient = svg.append("defs").append("linearGradient").attr("id", "heatmap-gradient").attr("x1", "0%").attr("y1", "100%").attr("x2", "0%").attr("y2", "0%");
    gradient.append("stop").attr("offset", "0%").attr("stop-color", color(extent[0]));
    gradient.append("stop").attr("offset", "100%").attr("stop-color", color(extent[1]));
    svg
      .append("rect")
      .attr("x", legendX)
      .attr("y", plotY)
      .attr("width", 10)
      .attr("height", plotHeight)
      .attr("rx", 5)
      .attr("fill", "url(#heatmap-gradient)");
    svg.append("text").attr("x", legendX + 15).attr("y", plotY + 7).attr("font-size", 9).attr("font-weight", 700).attr("fill", "#3f5d6d").text("高");
    svg.append("text").attr("x", legendX + 15).attr("y", plotY + plotHeight).attr("font-size", 9).attr("font-weight", 700).attr("fill", "#3f5d6d").text("低");
    svg
      .append("text")
      .attr("x", legendX + 16)
      .attr("y", plotY + plotHeight / 2)
      .attr("font-size", 10)
      .attr("font-weight", 700)
      .attr("fill", "#4d6776")
      .attr("writing-mode", "vertical-rl")
      .attr("text-anchor", "middle")
      .text("相似度");
  }, [matrix]);

  useEffect(() => {
    const selectedKey = selectedPair ? new Set([selectedPair.join("::"), [...selectedPair].reverse().join("::")]) : new Set();
    d3.select(ref.current)
      .selectAll(".heatmap-cell")
      .attr("stroke", "rgba(255,255,255,0.16)")
      .attr("stroke-width", 0.2);
    ref.current?.__heatmapUpdateSelection?.(selectedPair);
  }, [ref, selectedPair]);

  return (
    <div ref={shellRef} className="heatmap-shell">
      <div ref={ref} className="chart-canvas" />
      <div ref={tooltipRef} className={`heatmap-tooltip ${hovered ? "visible" : ""}`}>
        {hovered ? (
          <>
            <span>ID {hovered.x}</span>
            <span>ID {hovered.y}</span>
            <strong>相似度 {hovered.value}</strong>
          </>
        ) : null}
      </div>
    </div>
  );
}

export function BubbleChart({ portrait, onFeaturePick }) {
  const [dimension, setDimension] = useState("overview");
  const [activeBubble, setActiveBubble] = useState(null);
  const dimensionEntries = Object.entries(portrait?.dimensions || {});
  const selectedDimension = portrait?.dimensions?.[dimension] ? dimension : dimensionEntries[0]?.[0] || "overview";
  const current = portrait?.dimensions?.[selectedDimension] || { label: "职位总览", rows: [] };
  const rows = useMemo(() => {
    const sourceRows = current.rows || [];
    if (selectedDimension !== "company") return sourceRows;
    return Array.from(d3.group(sourceRows, (row) => row.role).values()).flatMap((roleRows) => {
      const sortedRows = roleRows.slice().sort((left, right) => Number(right.value) - Number(left.value));
      return sortedRows.slice(0, 10);
    });
  }, [current.rows, selectedDimension]);
  const colors = {
    控制台选中职位: "#17699d",
    层级推荐职位: "#079d80",
    X职位: "#17699d",
    Y职位: "#079d80",
  };
  const isMatrixPortrait = portrait?.source === "职位差异分析图";
  const jobsForLegend = useMemo(() => {
    if (portrait?.jobs?.length) return portrait.jobs.slice(0, 2);
    return isMatrixPortrait
      ? [
        { role: "X职位", jobShort: "X职位" },
        { role: "Y职位", jobShort: "Y职位" },
      ]
      : [
        { role: "控制台选中职位", jobShort: "X职位" },
        { role: "层级推荐职位", jobShort: "Y职位" },
      ];
  }, [isMatrixPortrait, portrait?.jobs]);
  const legendLabel = (role, index) => {
    if (role === "X职位" || role === "Y职位") return role;
    return index === 0 ? "控制台选中" : "层级推荐";
  };
  const bubbleLabel = (name, radius) => {
    const text = String(name);
    if (selectedDimension === "company" && text.startsWith("company_")) return `C${text.slice(-6)}`;
    if (selectedDimension === "industry" && text.startsWith("type_")) return text.slice(5, 5 + (radius > 18 ? 6 : 4));
    return text.slice(0, radius > 18 ? 6 : 4);
  };
  const ref = useRef(null);
  useEffect(() => {
    if (!ref.current) return;
    const node = ref.current;

    let svg = d3.select(node).select("svg");
    if (svg.empty()) {
      svg = d3.select(node).append("svg").attr("class", "portrait-svg");
      const defs = svg.append("defs");
      const filter = defs
        .append("filter")
        .attr("id", "portrait-bubble-shadow")
        .attr("x", "-20%")
        .attr("y", "-20%")
        .attr("width", "140%")
        .attr("height", "140%");
      filter.append("feDropShadow").attr("dx", 0).attr("dy", 3).attr("stdDeviation", 3.6).attr("flood-color", "#58758a").attr("flood-opacity", 0.28);
    }

    const width = node.clientWidth || 320;
    const height = node.clientHeight || 220;
    svg.attr("width", width).attr("height", height);

    const chartHeight = Math.max(120, height);
    const jobs = jobsForLegend;
    const rowsByRole = d3.group(rows, (row) => row.role);
    const panelWidth = width / Math.max(1, jobs.length);
    const innerWidth = Math.max(80, panelWidth);
    const innerHeight = Math.max(90, chartHeight - 28);
    const maxGlobalValue = d3.max(rows, (row) => Number(row.value) || 1) || 1;
    const maxR = Math.min(innerWidth, innerHeight) / 4.2;
    const rScale = d3.scaleSqrt().domain([0, maxGlobalValue]).range([24, maxR]);

    const packedData = jobs.map(job => {
      const packRows = rowsByRole.get(job.role) || [];
      const nodes = packRows.map(row => ({
        data: row,
        r: rScale(Number(row.value) || 1)
      }));
      d3.packSiblings(nodes);
      let minX = 0, maxX = 0, minY = 0, maxY = 0;
      if (nodes.length > 0) {
        minX = d3.min(nodes, d => d.x - d.r);
        maxX = d3.max(nodes, d => d.x + d.r);
        minY = d3.min(nodes, d => d.y - d.r);
        maxY = d3.max(nodes, d => d.y + d.r);
      }
      return { job, nodes, width: maxX - minX, height: maxY - minY };
    });

    const maxClusterWidth = d3.max(packedData, d => d.width) || innerWidth;
    const maxClusterHeight = d3.max(packedData, d => d.height) || innerHeight;
    const scaleFactor = Math.min(1, (innerWidth - 20) / maxClusterWidth, (innerHeight - 20) / maxClusterHeight);

    packedData.forEach(({ nodes }) => {
      nodes.forEach(d => {
        d.r *= scaleFactor;
        d.x *= scaleFactor;
        d.y *= scaleFactor;
      });
    });
    const packedDataMap = new Map(packedData.map(d => [d.job.role, d]));

    svg.selectAll("rect.bg")
      .data([null])
      .join("rect")
      .attr("class", "bg")
      .attr("x", 0)
      .attr("y", 6)
      .attr("width", width)
      .attr("height", chartHeight - 28)
      .attr("fill", "#ffffff")
      .attr("stroke", "#e1eaf0");

    svg.selectAll("g.portrait-pack")
      .data(jobs, d => d.role)
      .join("g")
      .attr("class", "portrait-pack")
      .attr("transform", (_, index) => `translate(${index * panelWidth},0)`)
      .each(function drawPack(job) {
        const { nodes } = packedDataMap.get(job.role);
        const packRows = rowsByRole.get(job.role) || [];
        const panel = d3.select(this);
        const rawValues = packRows.map((row) => Number(row.value) || 1);
        const valueExtent = d3.extent(rawValues);
        const colorScale = d3
          .scaleLinear()
          .domain(valueExtent[0] === valueExtent[1] ? [0, valueExtent[1] || 1] : valueExtent)
          .range(job.role === "控制台选中职位" || job.role === "X职位" ? ["#d1ebf7", "#12699f"] : ["#cef1e7", "#079b80"])
          .interpolate(d3.interpolateRgb);
        const opacityScale = d3
          .scaleLinear()
          .domain(valueExtent[0] === valueExtent[1] ? [0, valueExtent[1] || 1] : valueExtent)
          .range([0.74, 0.96]);

        const bubblesGroup = panel.selectAll("g.bubbles-container")
          .data([null])
          .join("g")
          .attr("class", "bubbles-container")
          .attr("transform", `translate(${innerWidth / 2}, ${innerHeight / 2 + 6})`);

        const bubbles = bubblesGroup
          .selectAll("g.bubble")
          .data(nodes, d => d.data.name)
          .join("g")
          .attr("class", "bubble")
          .attr("cursor", "pointer")
          .on("click", (event, d) => {
            event.stopPropagation();
            setActiveBubble({
              key: `${selectedDimension}-${d.data.jobId}-${d.data.name}`,
              dimension: selectedDimension,
              name: d.data.name,
              value: d.data.value,
              jobId: d.data.jobId,
              role: d.data.role,
            });
            onFeaturePick?.({
              dimension: selectedDimension,
              name: d.data.name,
              jobId: d.data.jobId,
              localOnly: selectedDimension !== "city",
            });
          });

        const textColor = (d) => {
          const color = d3.color(colorScale(Number(d.data.value) || 0));
          return color && color.r * 0.299 + color.g * 0.587 + color.b * 0.114 < 138 ? "#ffffff" : "#263a45";
        };

        // Smoothly transition positions
        bubbles.transition().duration(450).ease(d3.easeCubicOut)
          .attr("transform", d => `translate(${d.x},${d.y})`);

        bubbles.selectAll("circle")
          .data(d => [d])
          .join("circle")
          .attr("filter", "url(#portrait-bubble-shadow)")
          .attr("stroke", (d) => (activeBubble?.key === `${selectedDimension}-${d.data.jobId}-${d.data.name}` ? "#ffcb4d" : "#ffffff"))
          .attr("stroke-opacity", 0.55)
          .attr("stroke-width", (d) => (activeBubble?.key === `${selectedDimension}-${d.data.jobId}-${d.data.name}` ? 2.4 : 0.8))
          .transition().duration(450).ease(d3.easeCubicOut)
          .attr("r", (d) => d.r)
          .attr("fill", (d) => colorScale(Number(d.data.value) || 0))
          .attr("fill-opacity", (d) => opacityScale(Number(d.data.value) || 0));

        bubbles.selectAll("text.label-name")
          .data(d => [d])
          .join("text")
          .attr("class", "label-name")
          .attr("text-anchor", "middle")
          .attr("pointer-events", "none")
          .text((d) => bubbleLabel(d.data.name, d.r))
          .transition().duration(450).ease(d3.easeCubicOut)
          .attr("dy", (d) => (d.r > 16 ? "-0.15em" : "-0.05em"))
          .attr("font-size", (d) => Math.max(7, Math.min(11, d.r / 3.1)))
          .attr("font-weight", 700)
          .attr("fill", textColor);

        bubbles.selectAll("text.label-val")
          .data(d => [d])
          .join("text")
          .attr("class", "label-val")
          .attr("text-anchor", "middle")
          .attr("pointer-events", "none")
          .text((d) => Number(d.data.value).toLocaleString())
          .transition().duration(450).ease(d3.easeCubicOut)
          .attr("dy", (d) => (d.r > 16 ? "1.05em" : "1.05em"))
          .attr("font-size", (d) => Math.max(7, Math.min(10, d.r / 4.2)))
          .attr("font-weight", 700)
          .attr("fill", textColor);

        bubbles.selectAll("title")
          .data(d => [d])
          .join("title")
          .text((d) => `${d.data.role}\nID ${d.data.jobId}\n${current.label}: ${d.data.name}\n数量 ${Number(d.data.value).toLocaleString()}`);

        panel.selectAll("text.job-title")
          .data([job])
          .join("text")
          .attr("class", "job-title")
          .attr("text-anchor", "middle")
          .attr("font-size", 10)
          .attr("font-weight", 700)
          .attr("fill", colors[job.role] || "#3f6f8c")
          .text(job.jobShort)
          .attr("x", panelWidth / 2)
          .attr("y", chartHeight - 6);
      });
  }, [rows, current.label, selectedDimension, onFeaturePick, jobsForLegend, activeBubble]);

  return (
    <div className="portrait-shell">
      <div className="portrait-toolbar">
        <div className="portrait-legend">
          {jobsForLegend.map((job, index) => (
            <span key={`${job.role}-${index}`}>
              <i className={index === 0 ? "selected" : "recommended"} />
              {legendLabel(job.role, index)}
            </span>
          ))}
        </div>
        <select
          value={selectedDimension}
          onChange={(event) => {
            setActiveBubble(null);
            setDimension(event.target.value);
          }}
        >
          {dimensionEntries.map(([key, value]) => (
            <option key={key} value={key}>
              {value.label}
            </option>
          ))}
        </select>
      </div>
      <div ref={ref} className="portrait-canvas" />
    </div>
  );
}

export function CityTreemap({ data, selectedCity = "", similarities = {}, showSimilar = false, onPickCity }) {
  const shellRef = useRef(null);
  const zoomTransformRef = useRef(d3.zoomIdentity);
  const metricOptions = [
    { key: "salary", label: "平均工资", format: (value) => `${Math.round(value).toLocaleString("zh-CN")}元` },
    { key: "education", label: "平均学历要求", format: (value) => Number(value).toFixed(2) },
    { key: "experience", label: "平均经验要求", format: (value) => Number(value).toFixed(2) },
  ];
  const [metric, setMetric] = useState("salary");
  const [hovered, setHovered] = useState(null);
  const metricMeta = metricOptions.find((item) => item.key === metric) || metricOptions[0];
  const valueExtent = useMemo(() => {
    const values = (data || []).map((item) => Number(item[metric]) || 0);
    return d3.extent(values.length ? values : [0, 1]);
  }, [data, metric]);
  const activeCity = selectedCity || "";
  const similarCities = useMemo(
    () => (showSimilar && activeCity ? new Map((similarities?.[activeCity] || []).map((item) => [item.city, item.similarity])) : new Map()),
    [activeCity, showSimilar, similarities],
  );
  const visibleData = data || [];

  const ref = useD3((node) => {
    const { width, height, svg } = baseSvg(node);
    const margin = { top: 30, right: 14, bottom: 22, left: 14 };
    const plotWidth = Math.max(80, width - margin.left - margin.right);
    const plotHeight = Math.max(80, height - margin.top - margin.bottom);
    const metricValues = visibleData.map((item) => Number(item[metric]) || 0).filter(Number.isFinite);
    const shadeIndex = d3
      .scaleQuantile()
      .domain(metricValues.length ? metricValues : [0, 1])
      .range([0, 1, 2, 3, 4, 5]);
    const cityPalettes = {
      一线城市: ["#bed4ed", "#8eb4de", "#6598ce", "#427bbb", "#2562a3", "#124981"],
      二线城市: ["#fff8bf", "#ffef8a", "#ffe25a", "#ffd42b", "#f4c300", "#d8ad00"],
      三线城市: ["#d7f1d0", "#afe39f", "#82cf72", "#58b755", "#2e9b3f", "#14792c"],
    };
    const grouped = ["一线城市", "二线城市", "三线城市"]
      .map((cluster) => ({
        name: cluster,
        children: visibleData.filter((item) => item.cluster === cluster).sort((left, right) => (Number(right.total) || 0) - (Number(left.total) || 0)),
      }))
      .filter((group) => group.children.length);
    const clipId = `city-treemap-clip-${metric}`;
    const root = d3
      .treemap()
      .size([plotWidth, plotHeight])
      .tile(d3.treemapBinary)
      .paddingInner(1)
      .paddingOuter(0)
      .paddingTop(0)
      .round(false)(
      d3
        .hierarchy({ children: grouped })
        .sum((d) => Number(d.total) || 0)
        .sort((left, right) => (right.value || 0) - (left.value || 0)),
    );
    const leaves = root.leaves();
    const cityOf = (d) => d?.data?.city || "";
    const visibleSimilarLeaves = showSimilar ? leaves.filter((d) => cityOf(d) !== activeCity && similarCities.has(cityOf(d))) : [];

    const legendText = activeCity
      ? showSimilar
        ? `紫色: 当前区域；红色: 相似地域 ${visibleSimilarLeaves.length} 个`
        : "紫色: 当前区域"
      : "一线城市: 蓝色；二线城市: 黄色；三线城市: 绿色";

    svg
      .append("text")
      .attr("x", width / 2)
      .attr("y", 14)
      .attr("text-anchor", "middle")
      .attr("font-size", 10)
      .attr("fill", "#667984")
      .text(legendText);

    svg
      .append("defs")
      .append("clipPath")
      .attr("id", clipId)
      .append("rect")
      .attr("x", 0)
      .attr("y", 0)
      .attr("width", plotWidth)
      .attr("height", plotHeight);

    const viewport = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`).attr("clip-path", `url(#${clipId})`);
    viewport
      .append("rect")
      .attr("width", plotWidth)
      .attr("height", plotHeight)
      .attr("fill", "transparent")
      .attr("pointer-events", "all");
    const plot = viewport.append("g");
    const highlightLayer = viewport.append("g").attr("pointer-events", "none").style("pointer-events", "none");
    const hitLayer = viewport.append("g").attr("class", "city-hit-layer");
    const normalizeTransform = (transform) => ({
      x: Number.isFinite(transform?.x) ? transform.x : 0,
      y: Number.isFinite(transform?.y) ? transform.y : 0,
      k: Number.isFinite(transform?.k) ? transform.k : 1,
    });
    const clampTransform = (transform) => {
      const next = normalizeTransform(transform);
      const k = Math.max(1, Math.min(80, next.k));
      const minX = plotWidth - plotWidth * k;
      const minY = plotHeight - plotHeight * k;
      return {
        x: Math.max(minX, Math.min(0, next.x)),
        y: Math.max(minY, Math.min(0, next.y)),
        k,
      };
    };
    const updateZoomLabels = (scale = 1) => {
      plot
        .selectAll("text.city-label")
        .attr("font-size", (d) => {
          const scaledWidth = (d.x1 - d.x0) * scale;
          const scaledHeight = (d.y1 - d.y0) * scale;
          return scaledWidth > 48 && scaledHeight > 22 ? 10 : 8;
        })
        .text((d) => {
          const scaledWidth = (d.x1 - d.x0) * scale;
          const scaledHeight = (d.y1 - d.y0) * scale;
          return scaledWidth > 22 && scaledHeight > 13 ? cityOf(d) : "";
        });
    };
    const applyTransform = (transform) => {
      const next = clampTransform(transform);
      zoomTransformRef.current = next;
      plot.attr("transform", `translate(${next.x},${next.y}) scale(${next.k})`);
      highlightLayer.attr("transform", `translate(${next.x},${next.y}) scale(${next.k})`);
      hitLayer.attr("transform", `translate(${next.x},${next.y}) scale(${next.k})`);
      updateZoomLabels(next.k);
    };
    viewport
      .style("cursor", "grab")
      .style("touch-action", "none");
    const viewportNode = viewport.node();
    let panStart = null;
    let suppressNextClick = false;
    let cellPress = null;
    const startPan = (event) => {
      if (event.button !== 0) return;
      panStart = {
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        transform: normalizeTransform(zoomTransformRef.current),
        moved: false,
      };
      viewport.style("cursor", "grabbing");
    };
    const movePan = (event) => {
      if (!panStart || event.pointerId !== panStart.pointerId || (event.buttons & 1) !== 1) return;
      const dx = event.clientX - panStart.x;
      const dy = event.clientY - panStart.y;
      if (!panStart.moved && Math.hypot(dx, dy) < 4) return;
      panStart.moved = true;
      event.preventDefault();
      applyTransform({
        x: panStart.transform.x + dx,
        y: panStart.transform.y + dy,
        k: panStart.transform.k,
      });
    };
    const stopPan = (event) => {
      if (!panStart || event.pointerId !== panStart.pointerId) return;
      suppressNextClick = panStart.moved;
      panStart = null;
      viewport.style("cursor", "grab");
    };
    const zoomWithWheel = (event) => {
      event.preventDefault();
      const current = normalizeTransform(zoomTransformRef.current);
      const [pointerX, pointerY] = d3.pointer(event, viewportNode);
      const nextK = Math.max(1, Math.min(80, current.k * Math.exp(-event.deltaY * 0.0013)));
      const ratio = nextK / current.k;
      applyTransform({
        x: pointerX - (pointerX - current.x) * ratio,
        y: pointerY - (pointerY - current.y) * ratio,
        k: nextK,
      });
    };
    viewport
      .on("pointerdown.city-pan", startPan)
      .on("pointermove.city-pan", movePan)
      .on("pointerup.city-pan pointercancel.city-pan", stopPan);
    viewportNode?.addEventListener("wheel", zoomWithWheel, { passive: false });
    const rememberCellPress = (event, d) => {
      if (event.button !== 0) return;
      event.stopPropagation();
      cellPress = {
        pointerId: event.pointerId,
        city: cityOf(d),
        x: event.clientX,
        y: event.clientY,
      };
    };
    const pickCellOnRelease = (event, d) => {
      const city = cityOf(d);
      if (!cellPress || cellPress.pointerId !== event.pointerId || cellPress.city !== city) {
        cellPress = null;
        return;
      }
      const moved = Math.hypot(event.clientX - cellPress.x, event.clientY - cellPress.y);
      cellPress = null;
      if (moved > 4) return;
      event.stopPropagation();
      panStart = null;
      viewport.style("cursor", "grab");
      suppressNextClick = true;
      if (city) onPickCity?.(city);
    };
    const pickCity = (event, d) => {
      event.stopPropagation();
      if (suppressNextClick) {
        suppressNextClick = false;
        return;
      }
      const city = cityOf(d);
      if (city) onPickCity?.(city);
    };
    const showCityTooltip = (event, d) => {
      const city = cityOf(d);
      setHovered({
        ...d.data,
        city,
        x: event.clientX,
        y: event.clientY,
        similarity: showSimilar ? similarCities.get(city) : null,
      });
    };
    const moveCityTooltip = (event) => {
      setHovered((current) => (current ? { ...current, x: event.clientX, y: event.clientY } : current));
    };
    const hideCityTooltip = () => {
      setHovered(null);
    };
    plot
      .selectAll("g.city-cell")
      .data(leaves)
      .join("g")
      .attr("class", "city-cell")
      .attr("data-city", (d) => cityOf(d))
      .attr("transform", (d) => `translate(${d.x0},${d.y0})`)
      .call((g) => {
        g.append("rect")
          .attr("width", (d) => Math.max(0, d.x1 - d.x0))
          .attr("height", (d) => Math.max(0, d.y1 - d.y0))
          .attr("fill", (d) => {
            const palette = cityPalettes[d.data.cluster] || cityPalettes["一线城市"];
            return palette[shadeIndex(Number(d.data[metric]) || 0)] || palette[0];
          })
          .style("cursor", "pointer")
          .attr("stroke", (d) => {
            if (cityOf(d) === activeCity) return "#7e3ff2";
            return "#ffffff";
          })
          .attr("stroke-width", (d) => {
            if (cityOf(d) === activeCity) return 2.8;
            return 0.7;
          })
          .attr("stroke-dasharray", null)
          .attr("filter", (d) => (cityOf(d) === activeCity ? "drop-shadow(0 2px 5px rgba(40,55,70,0.28))" : null))
          .attr("pointer-events", "none");
        g.append("text")
          .attr("class", "city-label")
          .attr("x", (d) => Math.max(4, (d.x1 - d.x0) / 2))
          .attr("y", (d) => Math.max(14, (d.y1 - d.y0) / 2))
          .attr("text-anchor", "middle")
          .attr("dominant-baseline", "middle")
          .attr("font-size", (d) => (d.x1 - d.x0 > 46 && d.y1 - d.y0 > 24 ? 10 : 8))
          .attr("font-weight", 700)
          .attr("fill", "#ffffff")
          .attr("pointer-events", "none")
          .text((d) => (d.x1 - d.x0 > 24 && d.y1 - d.y0 > 15 ? cityOf(d) : ""));
      });
    highlightLayer
      .selectAll("rect.city-similar-highlight")
      .data(visibleSimilarLeaves, (d) => cityOf(d))
      .join("rect")
      .attr("class", "city-similar-highlight")
      .attr("x", (d) => d.x0)
      .attr("y", (d) => d.y0)
      .attr("width", (d) => Math.max(0, d.x1 - d.x0))
      .attr("height", (d) => Math.max(0, d.y1 - d.y0))
      .attr("fill", "rgba(255, 64, 64, 0.12)")
      .attr("stroke", "#ff3434")
      .attr("stroke-width", 2.2)
      .attr("vector-effect", "non-scaling-stroke")
      .attr("pointer-events", "none")
      .attr("filter", "drop-shadow(0 0 4px rgba(255, 52, 52, 0.45))");
    highlightLayer
      .selectAll("rect.city-active-highlight")
      .data(activeCity ? leaves.filter((d) => cityOf(d) === activeCity) : [], (d) => cityOf(d))
      .join("rect")
      .attr("class", "city-active-highlight")
      .attr("x", (d) => d.x0)
      .attr("y", (d) => d.y0)
      .attr("width", (d) => Math.max(0, d.x1 - d.x0))
      .attr("height", (d) => Math.max(0, d.y1 - d.y0))
      .attr("fill", "rgba(126, 63, 242, 0.1)")
      .attr("stroke", "#7e3ff2")
      .attr("stroke-width", 3)
      .attr("vector-effect", "non-scaling-stroke")
      .attr("pointer-events", "none")
      .attr("filter", "drop-shadow(0 0 5px rgba(126, 63, 242, 0.5))");
    hitLayer
      .selectAll("rect.city-hit")
      .data(leaves, (d) => cityOf(d))
      .join("rect")
      .attr("class", "city-hit")
      .attr("data-city", (d) => cityOf(d))
      .attr("x", (d) => d.x0)
      .attr("y", (d) => d.y0)
      .attr("width", (d) => Math.max(0, d.x1 - d.x0))
      .attr("height", (d) => Math.max(0, d.y1 - d.y0))
      .attr("fill", "transparent")
      .attr("pointer-events", "all")
      .style("cursor", "pointer")
      .on("mouseenter", showCityTooltip)
      .on("mousemove", moveCityTooltip)
      .on("mouseleave", hideCityTooltip)
      .on("pointerdown", rememberCellPress)
      .on("pointerup", pickCellOnRelease)
      .on("pointercancel", () => {
        cellPress = null;
      })
      .on("click", pickCity);
    applyTransform(zoomTransformRef.current);
  }, [visibleData, metric, metricMeta, valueExtent, activeCity, showSimilar, similarCities, onPickCity]);

  const selectedProfile = data?.find((item) => item.city === activeCity) || null;

  const clearHovered = () => setHovered(null);
  useClearHoverOutside(shellRef, setHovered, Boolean(hovered));

  return (
    <div ref={shellRef} className="city-treemap-shell" onMouseLeave={clearHovered} onPointerLeave={clearHovered}>
      <div className="city-treemap-toolbar">
        <label>
          选择对比维度:
          <select value={metric} onChange={(event) => setMetric(event.target.value)}>
            {metricOptions.map((item) => (
              <option key={item.key} value={item.key}>{item.label}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="city-treemap-canvas" ref={ref} />
      <div className="city-treemap-footer">
        <span>行政区域</span>
        <span>{selectedProfile?.cluster || "城市等级"}</span>
        <strong>{activeCity || "未选择"}</strong>
      </div>
      {hovered
        ? createPortal(
            <div className="city-treemap-tooltip" style={{ left: hovered.x, top: hovered.y, transform: "translate(-50%, calc(-100% - 10px))" }}>
              <strong>{hovered.city}</strong>
              <span>招聘总数: {Number(hovered.total || 0).toLocaleString("zh-CN")}条</span>
              <span>平均工资: {Math.round(Number(hovered.salary) || 0).toLocaleString("zh-CN")}元</span>
              <span>平均经验要求: {Number(hovered.experience || 0).toFixed(2)}</span>
              <span>平均学历要求: {Number(hovered.education || 0).toFixed(2)}</span>
              <span>城市等级: {hovered.cluster}</span>
              {hovered.similarity ? <span>相似度: {Number(hovered.similarity).toFixed(3)}</span> : null}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

export function ParallelCoordinates({ data }) {
  const [activeClusters, setActiveClusters] = useState([]);
  const [hovered, setHovered] = useState(null);
  const clusters = ["朝阳行业", "小众行业", "中坚行业", "精英行业"];
  const colors = {
    朝阳行业: "#d8c15b",
    小众行业: "#9fd78c",
    中坚行业: "#78bdd6",
    精英行业: "#1f78b4",
  };
  const labels = {
    industry_id: "id",
    salary: "平均薪酬",
    education: "学历值",
    experience: "经验等级",
    total: "招聘数量",
  };
  const dimensions = ["industry_id", "salary", "education", "experience", "total"];
  const visibleData = useMemo(() => {
    if (!activeClusters.length) return data || [];
    return (data || []).filter((item) => activeClusters.includes(item.cluster));
  }, [activeClusters, data]);

  const ref = useD3((node) => {
    const rows = visibleData || [];
    const { width, height, svg } = baseSvg(node);
    const margin = { top: 38, right: 26, bottom: 22, left: 36 };
    const x = d3.scalePoint().domain(dimensions).range([margin.left, width - margin.right]).padding(0.08);
    const scales = Object.fromEntries(
      dimensions.map((key) => {
        const extent = d3.extent(data || [], (d) => Number(d[key]) || 0);
        const domain = extent[0] === extent[1] ? [0, extent[1] || 1] : extent;
        return [key, d3.scaleLinear().domain(domain).nice().range([height - margin.bottom, margin.top])];
      }),
    );
    const line = d3.line();
    const pathFor = (d) => line(dimensions.map((key) => [x(key), scales[key](Number(d[key]) || 0)]));

    svg
      .append("rect")
      .attr("x", 0)
      .attr("y", 0)
      .attr("width", width)
      .attr("height", height)
      .attr("fill", "#fff");

    const legend = svg.append("g").attr("transform", `translate(${Math.max(8, width / 2 - 150)},${height - 13})`);
    clusters.forEach((cluster, index) => {
      const item = legend.append("g").attr("transform", `translate(${index * 74},0)`).style("cursor", "pointer");
      const selected = !activeClusters.length || activeClusters.includes(cluster);
      item
        .append("path")
        .attr("d", "M0,-7 L7,0 L0,7 L-7,0 Z")
        .attr("fill", selected ? colors[cluster] : "#b8bec2")
        .attr("opacity", selected ? 0.95 : 0.45);
      item
        .append("text")
        .attr("x", 10)
        .attr("y", 4)
        .attr("font-size", 10)
        .attr("fill", selected ? "#536670" : "#9aa4aa")
        .text(cluster);
      item.on("click", () => {
        setActiveClusters((current) => {
          if (!current.length) return [cluster];
          if (current.includes(cluster)) {
            const next = current.filter((itemName) => itemName !== cluster);
            return next.length ? next : [];
          }
          return [...current, cluster];
        });
      });
    });

    const axisLayer = svg.append("g");
    dimensions.forEach((key) => {
      const axis = d3.axisLeft(scales[key]).ticks(4);
      const group = axisLayer.append("g").attr("transform", `translate(${x(key)},0)`).call(axis);
      group.selectAll("path,line").attr("stroke", "#b9dfe1");
      group.selectAll("text").attr("fill", "#6f7d86").attr("font-size", 10);
      svg
        .append("text")
        .attr("x", x(key))
        .attr("y", 15)
        .attr("text-anchor", "middle")
        .attr("font-size", 11)
        .attr("font-weight", 700)
        .attr("fill", "#58666e")
        .text(labels[key]);
    });

    svg
      .append("g")
      .selectAll("path")
      .data(rows, (d) => d.company_type)
      .join("path")
      .attr("fill", "none")
      .attr("stroke", (d) => colors[d.cluster] || "#91b7c6")
      .attr("stroke-width", (d) => (hovered?.company_type === d.company_type ? 2.4 : 1))
      .attr("opacity", (d) => (hovered && hovered.company_type !== d.company_type ? 0.1 : activeClusters.length ? 0.62 : 0.34))
      .attr("d", pathFor)
      .style("cursor", "crosshair")
      .on("mouseenter", (event, d) => {
        setHovered({
          ...d,
          x: event.clientX,
          y: event.clientY,
        });
      })
      .on("mousemove", (event, d) => {
        setHovered({
          ...d,
          x: event.clientX,
          y: event.clientY,
        });
      })
      .on("mouseleave", () => setHovered(null));

    const activePoints = hovered ? [hovered] : [];
    svg
      .append("g")
      .selectAll("circle")
      .data(activePoints.flatMap((item) => dimensions.map((key) => ({ item, key }))))
      .join("circle")
      .attr("cx", (d) => x(d.key))
      .attr("cy", (d) => scales[d.key](Number(d.item[d.key]) || 0))
      .attr("r", 3)
      .attr("fill", (d) => colors[d.item.cluster] || "#1f78b4")
      .attr("stroke", "#fff")
      .attr("stroke-width", 1);
  }, [data, visibleData, activeClusters, hovered]);

  const clearHovered = () => setHovered(null);
  useClearHoverOutside(ref, setHovered, Boolean(hovered));

  return (
    <div ref={ref} className="chart-canvas" onMouseLeave={clearHovered} onPointerLeave={clearHovered}>
      {hovered
        ? createPortal(
            <div className="city-treemap-tooltip" style={{ left: hovered.x, top: hovered.y, transform: "translate(12px, -50%)" }}>
              <strong>行业名: {hovered.cluster}</strong>
              <span>ID: {String(hovered.company_type || "").replace(/^type_/, "")}</span>
              <span>平均薪酬: {Math.round(Number(hovered.salary) || 0).toLocaleString("zh-CN")}</span>
              <span>学历值: {Number(hovered.education || 0).toFixed(2)}</span>
              <span>经验等级: {Number(hovered.experience || 0).toFixed(2)}</span>
              <span>招聘数量: {Number(hovered.total || 0).toLocaleString("zh-CN")}</span>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

export function EmergingJobs({ data, onPickJob }) {
  const [hovered, setHovered] = useState(null);
  const ref = useD3((node) => {
    const { width, height, svg } = baseSvg(node);
    const rows = (data || []).slice(0, 5);
    const top = 34;
    const bottom = 24;
    const rowHeight = (height - top - bottom) / Math.max(rows.length, 1);
    const contentWidth = Math.min(width - 12, 360);
    const contentLeft = Math.max(4, (width - contentWidth) / 2);
    const labelWidth = 42;
    const valueWidth = 62;
    const iconStart = contentLeft + labelWidth + 4;
    const iconGap = 2;
    const iconSize = Math.max(10, Math.min(17, (contentWidth - labelWidth - valueWidth - 16 - iconGap * 9) / 10));
    const iconStride = iconSize + iconGap;
    const iconBandWidth = 10 * iconSize + 9 * iconGap;
    const valueX = iconStart + iconBandWidth + 8;
    const salaryCenter = rowHeight * 0.28;
    const totalCenter = rowHeight * 0.68;
    const salaryMax = d3.max(rows, (d) => Number(d.average_median_salary) || 0) || 1;
    const totalMax = d3.max(rows, (d) => Number(d.total) || 0) || 1;
    const salaryAvg = d3.mean(rows, (d) => Number(d.average_median_salary) || 0) || 0;
    const totalAvg = d3.mean(rows, (d) => Number(d.total) || 0) || 0;
    const rankLabels = ["第一", "第二", "第三", "第四", "第五"];

    const iconUnits = (value, maxValue) => Math.max(0.35, Math.min(10, (Number(value) || 0) / maxValue * 10));

    const defs = svg.append("defs");
    defs
      .append("filter")
      .attr("id", "emerging-soft-shadow")
      .attr("x", "-30%")
      .attr("y", "-30%")
      .attr("width", "160%")
      .attr("height", "160%")
      .append("feDropShadow")
      .attr("dx", 0)
      .attr("dy", 1)
      .attr("stdDeviation", 0.7)
      .attr("flood-color", "#9ab0bc")
      .attr("flood-opacity", 0.25);

    svg
      .append("text")
      .attr("x", width / 2)
      .attr("y", 21)
      .attr("text-anchor", "middle")
      .attr("font-size", 15)
      .attr("font-weight", 800)
      .attr("fill", "#1f3440")
      .text("前五新兴职业");

    const drawDollar = (group, x, y, fillRatio, active) => {
      const item = group.append("g").attr("transform", `translate(${x},${y})`).attr("filter", active ? "url(#emerging-soft-shadow)" : null);
      item
        .append("rect")
        .attr("width", iconSize)
        .attr("height", iconSize)
        .attr("rx", 3)
        .attr("fill", "#f8fffd")
        .attr("stroke", "#14a98f")
        .attr("stroke-width", 1.4)
        .attr("opacity", fillRatio > 0 ? 1 : 0.25);
      item
        .append("rect")
        .attr("x", 2)
        .attr("y", 2)
        .attr("width", Math.max(0, iconSize - 4) * fillRatio)
        .attr("height", iconSize - 4)
        .attr("rx", 2)
        .attr("fill", "#17a085")
        .attr("opacity", 0.18 + fillRatio * 0.3);
      item
        .append("text")
        .attr("x", iconSize / 2)
        .attr("y", iconSize * 0.72)
        .attr("text-anchor", "middle")
        .attr("font-size", iconSize * 0.78)
        .attr("font-weight", 900)
        .attr("fill", fillRatio > 0 ? "#0c9b82" : "#d4dadd")
        .text("$");
    };

    const drawPerson = (group, x, y, fillRatio, active) => {
      const item = group.append("g").attr("transform", `translate(${x},${y})`).attr("filter", active ? "url(#emerging-soft-shadow)" : null);
      const color = fillRatio > 0 ? "#126da4" : "#d8dcdf";
      item.append("circle").attr("cx", iconSize / 2).attr("cy", iconSize * 0.32).attr("r", iconSize * 0.25).attr("fill", color);
      item
        .append("path")
        .attr(
          "d",
          `M${iconSize * 0.16},${iconSize * 0.95} C${iconSize * 0.18},${iconSize * 0.62} ${iconSize * 0.82},${iconSize * 0.62} ${iconSize * 0.84},${iconSize * 0.95} Z`,
        )
        .attr("fill", color);
      if (fillRatio < 1) {
        item.append("rect").attr("x", iconSize * fillRatio).attr("y", 0).attr("width", iconSize * (1 - fillRatio)).attr("height", iconSize).attr("fill", "#fff").attr("opacity", 0.72);
      }
    };

    const rowGroups = svg
      .append("g")
      .selectAll("g.emerging-row")
      .data(rows, (d) => d.job_title)
      .join("g")
      .attr("class", "emerging-row")
      .attr("transform", (_d, index) => `translate(0,${top + index * rowHeight})`)
      .style("cursor", "pointer")
      .on("click", (_event, d) => onPickJob?.(d.job_title));

    rowGroups
      .append("text")
      .attr("x", contentLeft + 6)
      .attr("y", salaryCenter + 4)
      .attr("font-size", 12)
      .attr("font-weight", 800)
      .attr("fill", "#1f3440")
      .text((_d, index) => rankLabels[index]);

    rowGroups
      .append("text")
      .attr("x", contentLeft + 6)
      .attr("y", totalCenter + 4)
      .attr("font-size", 11)
      .attr("font-weight", 700)
      .attr("fill", "#a0aab0")
      .text("职位");

    rowGroups.each(function (d, rowIndex) {
      const group = d3.select(this);
      const salaryUnits = iconUnits(d.average_median_salary, salaryMax);
      const totalUnits = iconUnits(d.total, totalMax);
      for (let index = 0; index < 10; index += 1) {
        const salaryFill = Math.max(0, Math.min(1, salaryUnits - index));
        const totalFill = Math.max(0, Math.min(1, totalUnits - index));
        const x = iconStart + index * iconStride;
        drawDollar(group, x, salaryCenter - iconSize / 2, salaryFill, hovered?.job_title === d.job_title);
        drawPerson(group, x, totalCenter - iconSize / 2, totalFill, hovered?.job_title === d.job_title);
      }

      const guideX = iconStart + Math.min(10, salaryUnits) * iconStride;
      group
        .append("line")
        .attr("x1", guideX)
        .attr("x2", guideX)
        .attr("y1", salaryCenter - iconSize * 0.72)
        .attr("y2", totalCenter + iconSize * 0.72)
        .attr("stroke", rowIndex % 2 ? "#b9a6ff" : "#73c66f")
        .attr("stroke-width", 1)
        .attr("stroke-dasharray", "3 2")
        .attr("opacity", 0.75);

      group
        .append("text")
        .attr("x", valueX)
        .attr("y", salaryCenter + 4)
        .attr("font-size", 12)
        .attr("font-weight", 800)
        .attr("fill", "#14a085")
        .text(`${Math.round(Number(d.average_median_salary) || 0).toLocaleString("zh-CN")}元`);
      group
        .append("text")
        .attr("x", valueX)
        .attr("y", totalCenter + 4)
        .attr("font-size", 12)
        .attr("font-weight", 800)
        .attr("fill", "#176da4")
        .text(`${Number(d.total || 0).toLocaleString("zh-CN")}人`);
    });

    rowGroups
      .append("rect")
      .attr("x", contentLeft)
      .attr("y", 0)
      .attr("width", contentWidth)
      .attr("height", rowHeight)
      .attr("fill", "transparent")
      .on("mouseenter", (event, d) => setHovered({ ...d, x: event.clientX, y: event.clientY }))
      .on("mousemove", (event, d) => setHovered({ ...d, x: event.clientX, y: event.clientY }))
      .on("mouseleave", () => setHovered(null));

    svg
      .append("text")
      .attr("x", contentLeft + labelWidth + 6)
      .attr("y", height - 8)
      .attr("font-size", 12)
      .attr("font-weight", 800)
      .attr("fill", "#313a40")
      .text(`平均值招聘人数: ${Number(totalAvg || 0).toFixed(1)}   平均薪资: ${Number(salaryAvg || 0).toFixed(1)}`);
  }, [data, hovered, onPickJob]);

  const clearHovered = () => setHovered(null);
  useClearHoverOutside(ref, setHovered, Boolean(hovered));

  return (
    <div ref={ref} className="chart-canvas" onMouseLeave={clearHovered} onPointerLeave={clearHovered}>
      {hovered
        ? createPortal(
            <div className="city-treemap-tooltip" style={{ left: hovered.x, top: hovered.y, transform: "translate(12px, -50%)" }}>
              <strong>职位ID: {String(hovered.job_title || "").slice(-18)}</strong>
              <span>招聘人数: {Number(hovered.total || 0).toLocaleString("zh-CN")}</span>
              <span>平均薪资: {Math.round(Number(hovered.average_median_salary) || 0).toLocaleString("zh-CN")}元</span>
              <span>职位占比: {Number(hovered.job_title_proportion || 0).toFixed(6)}</span>
              <span>城市占比: {Number(hovered.city_proportion || 0).toFixed(6)}</span>
              <span>评估值: {Number(hovered.score || 0).toFixed(4)}</span>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
