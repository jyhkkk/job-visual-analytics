import json
import math
import re
from pathlib import Path

import numpy as np
import pandas as pd


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT.parent / "JobWanted.xlsx"
OUTPUT = ROOT / "data" / "processed" / "dashboard.json"

EDUCATION_LEVEL = {
    "GW": 0,
    "Gw": 0,
    "Gi": 0,
    "GJ": 1,
    "Gh": 2,
    "Gy": 3,
    "GP": 4,
    "Go": 5,
    "GI": 6,
    "Gx": 7,
    "GZ": 8,
    "Gz": 9,
}

EXPERIENCE_LEVEL = {
    "ESu": 0,
    "EkP": 1,
    "Emc": 2,
    "Eby": 3,
    "EKk": 4,
    "EdD": 5,
    "Eas": 6,
    "Eqh": 7,
    "EzN": 8,
    "EaZ": 9,
}

SALARY_BINS = [
    (390, 5000, "0.39k-5k"),
    (5000, 6500, "5k-6.5k"),
    (6500, 8500, "6.5k-8.5k"),
    (8500, 12500, "8.5k-12.5k"),
    (12500, 510000, "12.5k-510k"),
]


def parse_salary(value):
    text = str(value).strip().replace(" ", "")
    if "面议" in text or "以上" in text or "元/单" in text:
        return None

    match = re.fullmatch(r"([\d.]+)-([\d.]+)[Kk][·*]?(\d+)薪", text)
    if match:
        low, high, months = map(float, match.groups())
        factor = months / 12
        return ("x-xK*N薪", low * 1000 * factor, high * 1000 * factor)

    match = re.fullmatch(r"([\d.]+)-([\d.]+)[Kk]", text)
    if match:
        low, high = map(float, match.groups())
        return ("x-xK", low * 1000, high * 1000)

    match = re.fullmatch(r"([\d.]+)-([\d.]+)元/月", text)
    if match:
        low, high = map(float, match.groups())
        return ("x-x元/月", low, high)

    match = re.fullmatch(r"([\d.]+)-([\d.]+)元/周", text)
    if match:
        low, high = map(float, match.groups())
        return ("x-x元/周", low * 4, high * 4)

    match = re.fullmatch(r"([\d.]+)-([\d.]+)元/天", text)
    if match:
        low, high = map(float, match.groups())
        return ("x-x元/天", low * 26, high * 26)

    match = re.fullmatch(r"([\d.]+)-([\d.]+)元/时", text)
    if match:
        low, high = map(float, match.groups())
        return ("x-x元/时", low * 8 * 26, high * 8 * 26)

    return None


def salary_bin(value):
    for low, high, label in SALARY_BINS:
        if low <= value <= high:
            return label
    return None


def robust_scale(frame):
    values = frame.to_numpy(dtype=float)
    median = np.median(values, axis=0)
    q1 = np.percentile(values, 25, axis=0)
    q3 = np.percentile(values, 75, axis=0)
    iqr = q3 - q1
    iqr[iqr == 0] = 1
    return (values - median) / iqr


def kmeans(values, k, iterations=40):
    if len(values) <= k:
        return np.arange(len(values)), values
    order = np.argsort(values[:, 0])
    picks = np.linspace(0, len(order) - 1, k, dtype=int)
    centers = values[order[picks]].copy()
    labels = np.zeros(len(values), dtype=int)
    for _ in range(iterations):
        distances = ((values[:, None, :] - centers[None, :, :]) ** 2).sum(axis=2)
        next_labels = distances.argmin(axis=1)
        next_centers = centers.copy()
        for i in range(k):
            members = values[next_labels == i]
            if len(members):
                next_centers[i] = members.mean(axis=0)
        if np.array_equal(labels, next_labels):
            centers = next_centers
            break
        labels = next_labels
        centers = next_centers
    return labels, centers


def pca_2d(values):
    centered = values - values.mean(axis=0)
    _, _, vt = np.linalg.svd(centered, full_matrices=False)
    coords = centered @ vt[:2].T
    return coords


def cosine_matrix(values):
    norms = np.linalg.norm(values, axis=1, keepdims=True)
    norms[norms == 0] = 1
    normalized = values / norms
    return normalized @ normalized.T * 10


def safe_number(value):
    if value is None:
        return None
    if isinstance(value, (np.integer,)):
        return int(value)
    if isinstance(value, (np.floating, float)):
        if math.isnan(value) or math.isinf(value):
            return None
        return round(float(value), 4)
    return value


def records(frame):
    clean = frame.replace({np.nan: None})
    return [{key: safe_number(value) for key, value in row.items()} for row in clean.to_dict("records")]


def cluster_labels(raw_labels, centers, names):
    order = np.argsort(centers[:, 0])[::-1]
    mapping = {int(cluster): names[index] for index, cluster in enumerate(order)}
    return [mapping[int(label)] for label in raw_labels]


def top_counts(series, n=10):
    return [{"name": str(k), "value": int(v)} for k, v in series.value_counts().head(n).items()]


def build_dashboard():
    df = pd.read_excel(SOURCE, sheet_name="second_data")
    parsed = df["salary"].map(parse_salary)
    df = df[parsed.notna()].copy()
    salary_parts = pd.DataFrame(parsed.dropna().tolist(), index=df.index, columns=["salary_mode", "salary_low", "salary_high"])
    df = pd.concat([df, salary_parts], axis=1)
    df["median_salary"] = (df["salary_low"] + df["salary_high"]) / 2
    df["salary_bin"] = df["median_salary"].map(salary_bin)
    df = df[df["salary_bin"].notna()].copy()
    df["education_level"] = df["education"].map(EDUCATION_LEVEL)
    df["experience_level"] = df["experience"].map(EXPERIENCE_LEVEL)
    df = df.dropna(subset=["education_level", "experience_level"])

    overview = {
        "rows": int(len(df)),
        "jobTitles": int(df["job_title"].nunique()),
        "cities": int(df["city"].nunique()),
        "industries": int(df["company_type"].nunique()),
        "companies": int(df["company"].nunique()),
        "avgSalary": round(float(df["median_salary"].mean()), 2),
    }

    job_group = df.groupby("job_title").agg(
        total=("job_title", "size"),
        salary_ave=("median_salary", "mean"),
        education_avg=("education_level", "mean"),
        experience_avg=("experience_level", "mean"),
        city_num=("city", "nunique"),
        industry_num=("company_type", "nunique"),
    )
    job_group = job_group[job_group["total"] >= 10].sort_values("total", ascending=False)
    job_features = job_group[["salary_ave", "education_avg", "experience_avg", "city_num", "total"]]
    job_scaled = robust_scale(job_features)
    job_labels, job_centers = kmeans(job_scaled, 4)
    label_names = ["高薪管理型", "优薪技能型", "平薪新人型", "基薪普及型"]
    job_group["cluster"] = cluster_labels(job_labels, job_centers, label_names)
    coords = pca_2d(job_scaled)
    job_group["x"] = coords[:, 0]
    job_group["y"] = coords[:, 1]
    job_cluster_records = records(job_group.reset_index().head(1200))

    matrix_source = job_group.head(36)
    matrix_values = robust_scale(matrix_source[["salary_ave", "education_avg", "experience_avg", "city_num", "total"]])
    sim = cosine_matrix(matrix_values)
    matrix = []
    ids = matrix_source.index.tolist()
    for y, source in enumerate(ids):
        for x, target in enumerate(ids):
            matrix.append({"x": target, "y": source, "value": round(float(sim[y, x]), 3)})

    default_jobs = ids[:2]
    job_profile_rows = []
    salary_box = []
    bubble_rows = []
    for job_id in default_jobs:
        subset = df[df["job_title"] == job_id]
        summary = job_group.loc[job_id]
        job_profile_rows.append(
            {
                "job_title": job_id,
                "total": int(summary["total"]),
                "salary": round(float(summary["salary_ave"]), 2),
                "cities": int(summary["city_num"]),
                "industries": int(summary["industry_num"]),
                "education": round(float(summary["education_avg"]), 2),
                "experience": round(float(summary["experience_avg"]), 2),
            }
        )
        qs = subset["median_salary"].quantile([0, 0.25, 0.5, 0.75, 1]).to_list()
        salary_box.append({"name": job_id[-6:], "values": [round(float(v), 2) for v in qs]})
        for exp, value in subset["experience"].value_counts().head(8).items():
            bubble_rows.append({"job": job_id[-6:], "name": str(exp), "value": int(value)})

    city_group = df.groupby("city").agg(
        total=("city", "size"),
        salary=("median_salary", "mean"),
        education=("education_level", "mean"),
        experience=("experience_level", "mean"),
    )
    city_scaled = robust_scale(city_group[["salary", "education", "experience"]])
    city_labels, city_centers = kmeans(city_scaled, 3)
    city_names = ["一线城市", "二线城市", "三线城市"]
    city_group["cluster"] = cluster_labels(city_labels, city_centers, city_names)
    top_city = city_group.sort_values("total", ascending=False).head(1).index[0]
    city_subset = df[df["city"] == top_city]
    city_features = {
        "city": top_city,
        "jobs": top_counts(city_subset["job_title"]),
        "industries": top_counts(city_subset["company_type"]),
    }

    salary_patterns = {}
    city_cluster_map = city_group["cluster"].to_dict()
    job_cluster_map = job_group["cluster"].to_dict()
    industry_counts = df.groupby("company_type").agg(
        total=("company_type", "size"),
        salary=("median_salary", "mean"),
        education=("education_level", "mean"),
        experience=("experience_level", "mean"),
    )
    industry_scaled = robust_scale(industry_counts[["salary", "education", "total"]])
    industry_labels, industry_centers = kmeans(industry_scaled, 4)
    industry_counts["cluster"] = cluster_labels(industry_labels, industry_centers, ["精英行业", "中坚行业", "朝阳行业", "小众行业"])
    industry_cluster_map = industry_counts["cluster"].to_dict()

    pattern_frame = df.copy()
    pattern_frame["city_cluster"] = pattern_frame["city"].map(city_cluster_map)
    pattern_frame["job_cluster"] = pattern_frame["job_title"].map(job_cluster_map)
    pattern_frame["industry_cluster"] = pattern_frame["company_type"].map(industry_cluster_map)
    for key, column in [("city", "city_cluster"), ("job", "job_cluster"), ("industry", "industry_cluster")]:
        table = pattern_frame.groupby([column, "salary_bin"]).size().reset_index(name="value")
        salary_patterns[key] = records(table.rename(columns={column: "category"}))

    ring_rows = []
    for mode, subset in df.groupby("salary_mode"):
        for salary_name, value in subset["salary_bin"].value_counts(normalize=True).items():
            ring_rows.append({"mode": mode, "ring": "薪资范围", "name": salary_name, "value": round(float(value) * 100, 2)})
        for edu, value in subset["education"].value_counts(normalize=True).head(5).items():
            ring_rows.append({"mode": mode, "ring": "学历要求", "name": str(edu), "value": round(float(value) * 100, 2)})
        for exp, value in subset["experience"].value_counts(normalize=True).head(5).items():
            ring_rows.append({"mode": mode, "ring": "经验要求", "name": str(exp), "value": round(float(value) * 100, 2)})

    industry_dynamic = industry_counts.reset_index().sort_values("total", ascending=False).head(80)

    high_salary = df[df["median_salary"] > df["median_salary"].mean()]
    top_jobs = high_salary["job_title"].value_counts().head(100).index
    top_cities = high_salary["city"].value_counts().head(14).index
    emerging_base = high_salary[
        high_salary["job_title"].isin(top_jobs)
        & high_salary["city"].isin(top_cities)
        & (high_salary["education_level"] >= 6)
    ]
    total_emerging = max(len(emerging_base), 1)
    emerging_rows = []
    for job_id, subset in emerging_base.groupby("job_title"):
        avg_salary = subset["median_salary"].mean()
        job_prop = len(subset) / total_emerging
        city_prop = subset["city"].value_counts(normalize=True).head(14).mean()
        score = avg_salary * job_prop * city_prop
        emerging_rows.append(
            {
                "job_title": job_id,
                "average_median_salary": round(float(avg_salary), 2),
                "job_title_proportion": round(float(job_prop), 6),
                "city_proportion": round(float(city_prop), 6),
                "score": round(float(score), 4),
                "total": int(len(subset)),
            }
        )
    emerging_jobs = sorted(emerging_rows, key=lambda row: row["score"], reverse=True)[:5]

    dashboard = {
        "overview": overview,
        "salaryBins": [label for _, _, label in SALARY_BINS],
        "jobClusters": job_cluster_records,
        "similarityMatrix": {"ids": [job[-6:] for job in ids], "values": matrix},
        "jobProfiles": job_profile_rows,
        "salaryBox": salary_box,
        "bubbles": bubble_rows,
        "cityProfiles": records(city_group.reset_index().sort_values("total", ascending=False).head(120)),
        "cityFeatures": city_features,
        "salaryPatterns": salary_patterns,
        "salaryModeRings": ring_rows,
        "industryDynamics": records(industry_dynamic),
        "emergingJobs": emerging_jobs,
    }

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(dashboard, ensure_ascii=False), encoding="utf-8")
    print(f"source rows: {len(pd.read_excel(SOURCE, sheet_name='second_data', usecols=[0]))}")
    print(f"processed rows: {len(df)}")
    print(f"job clusters: {len(job_group)}")
    print(f"wrote: {OUTPUT}")


if __name__ == "__main__":
    build_dashboard()
