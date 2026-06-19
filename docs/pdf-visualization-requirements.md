# PDF Visualization Requirements

Source: `二等作品-重庆大学-唐葆程/重庆大学-唐葆程-作品说明文档.pdf`

This file records the implementation checklist extracted from the full 32-page PDF. The app should be completed view by view in this order, preserving cross-view interaction.

## 1. Position Difference Analysis

1. 图 1.1 多维度职位聚类概览图
   - K-means on five job-level features after Robust scaling: average salary, average education, average experience, city count, job count.
   - t-SNE projection, four clusters: 优薪技能型, 基薪普及型, 平薪新人型, 高薪管理型.
   - Zoom, hover job information, lasso/multi-select regions.

2. 图 1.2 职位差异分析图
   - Data comes from lasso-selected jobs in 图 1.1.
   - Similarity matrix uses cosine similarity on the scaled job feature vector, multiplied by 10.
   - Hover shows both job IDs and similarity.
   - Click a matrix cell sends the two IDs to 图 1.3.

3. 图 1.3 职位详细信息图
   - Compares exactly two jobs from 图 1.2.
   - Four indicators: salary, city count, average education, average experience.
   - Hover on bars shows ID and value.

## 2. Multi-Angle Job Portrait

4. 图 2.1 控制台
   - Filters: administrative region, industry category, experience requirement, education requirement, salary range.
   - Slider filters by job recruitment count.
   - Reset clears all filters.
   - Job code input performs exact job search.

5. 图 2.2 多角度职业画像图
   - Blue bubbles represent the control-panel selected job.
   - Green bubbles represent the recommended job selected from 图 2.5.
   - Bubble size is the count under the current dimension.
   - Dimension selector: overview, administrative region, salary, experience, education, company, industry.
   - Bottom table switches between job IDs, education lookup, and experience lookup.
   - Hover shows concrete dimension information.
   - Clicking a bubble updates the corresponding control filter. If dimension is administrative region, 图 4.1 highlights the selected city.

6. 图 2.3 职位画像总览
   - Radar compares the same blue/green jobs as 图 2.2.
   - Indicators: job total, average salary, industry category count, company count, education, experience, administrative region count.
   - Updates from control panel, hierarchy list, and difference matrix.

7. 图 2.4 薪资对比盒须图
   - Boxplot compares salary distribution of the same blue/green jobs.
   - Shows min, Q1, median, Q3, max.
   - Hover shows salary statistics.

8. 图 2.5 职位层级列表
   - Lists recommended jobs by similarity to the current control-panel job.
   - Tiers: 同族职业 [6,10], 近缘职业 [0,6), 异类职业 [-10,0).
   - Red/yellow/orange borders distinguish the three tiers.
   - Hover shows job ID, similarity, and category.
   - Click selects the green recommended job and updates 图 2.2, 图 2.3, 图 2.4.

## 3. Salary Pattern Mining

9. 图 3.1 薪酬模式挖掘视图
   - Select dimension: city salary comparison, job salary comparison, industry salary comparison.
   - Salary bins on horizontal axis, clustered categories on vertical axis.
   - Categories can be toggled by click; hover shows details.

10. 图 3.2 薪酬模式对比环形图
   - Nested rings by salary mode.
   - Inner to outer rings: salary range, education requirement, experience requirement.
   - Ring length represents recruitment count proportion.
   - Hover shows feature and count/proportion.

## 4. Regional Recruiting Activity Portrait

11. 图 4.1 地域招聘活动画像
   - Treemap of cities, area by recruitment count.
   - Color categories: 一线城市, 二线城市, 三线城市.
   - Color depth maps selected metric: average salary, education, or experience.
   - Metric dropdown changes treemap.
   - Slider filters cities by selected metric range.
   - Click city updates control-panel administrative region, highlights selected city in orange/purple, and highlights top similar cities in red.

12. 图 4.2 地域特征
   - Shows top 10 jobs and top 10 industries for selected city.
   - Green bars for jobs, blue bars for industries.
   - Updates from 图 4.1 selected city.
   - Hover shows name and recruitment count.
   - Legend can hide/show job or industry bars.

## 5. Industry Dynamics And Emerging Jobs

13. 图 5.1 行业动态平行坐标图
   - Dimensions: ID, average salary, education value, experience level, recruitment count.
   - Lines are colored by industry cluster.
   - Click industry legend filters one or more industry clusters.
   - Hover shows industry category and ID.

14. 图 5.2 新兴职业展示
   - Top five emerging jobs from section 7.7 model.
   - Each job has salary row and recruitment-count row.
   - Green money icons represent average salary; blue person icons represent recruitment count.
   - Hover shows row details.
   - Click updates the control-panel job code.

## 6. System Overview

15. 图 6.1 系统概览
   - Full dashboard layout groups: A/B/C job difference, D/E/F/G/H job portrait, M/N salary pattern, J/K region, L/I emerging jobs and industry dynamics.

16. 图 6.2 分析流程
   - Cross-view workflow should preserve the PDF interaction chain rather than independent static charts.
