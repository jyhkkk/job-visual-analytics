import json
import math
import os
import re
from itertools import permutations
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.manifold import TSNE
from sklearn.preprocessing import RobustScaler


ROOT = Path(__file__).resolve().parents[1]
SOURCE = Path(os.environ.get("JOBWANTED_XLSX", ROOT.parent / "JobWanted.xlsx"))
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

JOB_CLUSTER_PROTOTYPES = [
    {
        "label": "高薪管理型",
        "salary_ave": 36781.55,
        "education_avg": 6.94,
        "experience_avg": 7.10,
        "city_num": 6.63,
        "total": 18.22,
    },
    {
        "label": "优薪技能型",
        "salary_ave": 19160.59,
        "education_avg": 6.50,
        "experience_avg": 6.77,
        "city_num": 10.89,
        "total": 43.58,
    },
    {
        "label": "平薪新人型",
        "salary_ave": 10902.50,
        "education_avg": 5.99,
        "experience_avg": 6.16,
        "city_num": 13.37,
        "total": 49.57,
    },
    {
        "label": "基薪普及型",
        "salary_ave": 6304.73,
        "education_avg": 5.09,
        "experience_avg": 5.50,
        "city_num": 23.03,
        "total": 66.70,
    },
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
    scaler = RobustScaler()
    return scaler.fit_transform(frame.to_numpy(dtype=float)), scaler


def kmeans(values, k):
    model = KMeans(n_clusters=k, random_state=42, n_init=20)
    labels = model.fit_predict(values)
    return labels, model.cluster_centers_


def tsne_2d(values):
    model = TSNE(
        n_components=2,
        perplexity=35,
        learning_rate="auto",
        init="pca",
        random_state=42,
        max_iter=1500,
    )
    return model.fit_transform(values)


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


def rank_values(values, higher_better=True):
    order = np.argsort(values)
    ranks = np.empty(len(values), dtype=float)
    for rank, index in enumerate(order):
        ranks[index] = rank
    if higher_better:
        return ranks
    return len(values) - 1 - ranks


def assign_unique_by_score(score_map):
    assigned = {}
    used = set()
    for label, scores in score_map:
        for index in np.argsort(scores)[::-1]:
            cluster_index = int(index)
            if cluster_index not in used:
                assigned[cluster_index] = label
                used.add(cluster_index)
                break
    return assigned


def salary_city_labels(raw_labels, centers, scaler):
    raw_centers = scaler.inverse_transform(centers)
    total = raw_centers[:, 0]
    salary = raw_centers[:, 1]
    industries = raw_centers[:, 2]
    education = raw_centers[:, 3]
    total_rank = rank_values(total)
    salary_rank = rank_values(salary)
    industry_rank = rank_values(industries)
    education_rank = rank_values(education)
    mapping = assign_unique_by_score(
        [
            ("中心城市", salary_rank * 1.4 + education_rank * 1.2 - total_rank * 0.3),
            ("大城市", total_rank * 1.4 + industry_rank * 1.2 + education_rank * 0.4),
            ("中小型城市", -(salary_rank + total_rank * 0.5 + education_rank * 0.4)),
        ]
    )
    return [mapping[int(label)] for label in raw_labels]


def salary_industry_labels(raw_labels, centers, scaler):
    raw_centers = scaler.inverse_transform(centers)
    total = raw_centers[:, 0]
    salary = raw_centers[:, 1]
    education = raw_centers[:, 2]
    total_rank = rank_values(total)
    salary_rank = rank_values(salary)
    education_rank = rank_values(education)
    mapping = assign_unique_by_score(
        [
            ("精英行业", salary_rank * 1.5 + education_rank * 1.2 - total_rank * 0.2),
            ("朝阳行业", total_rank * 1.5 - salary_rank * 0.25 - education_rank * 0.25),
            ("小众行业", -(salary_rank + education_rank + total_rank * 0.4)),
            ("中坚行业", salary_rank + education_rank + total_rank * 0.25),
        ]
    )
    return [mapping[int(label)] for label in raw_labels]


def salary_job_labels(raw_labels, centers, scaler):
    raw_centers = scaler.inverse_transform(centers)
    salary = raw_centers[:, 0]
    cities = raw_centers[:, 1]
    education = raw_centers[:, 2]
    experience = raw_centers[:, 3]
    industries = raw_centers[:, 4]
    salary_rank = rank_values(salary)
    spread_rank = rank_values(cities + industries)
    education_rank = rank_values(education)
    experience_rank = rank_values(experience)
    expert_rank = education_rank + experience_rank
    mapping = assign_unique_by_score(
        [
            ("高收入高级职业", salary_rank * 1.5 + expert_rank * 1.1 - spread_rank * 0.35),
            ("中高收入多元职业", salary_rank * 0.9 + spread_rank * 1.3 + expert_rank * 0.7),
            ("多样化职业", spread_rank * 1.6 - salary_rank * 0.45),
            ("低收入基础职业", -(salary_rank + expert_rank + spread_rank * 0.2)),
            ("中等收入专业职业", expert_rank * 1.2 + salary_rank * 0.45 - spread_rank * 0.35),
        ]
    )
    return [mapping[int(label)] for label in raw_labels]


def city_activity_labels(raw_labels, center_frame):
    total_rank = rank_values(center_frame["total"].to_numpy(dtype=float))
    salary_rank = rank_values(center_frame["salary"].to_numpy(dtype=float))
    education_rank = rank_values(center_frame["education"].to_numpy(dtype=float))
    experience_rank = rank_values(center_frame["experience"].to_numpy(dtype=float))
    mapping = assign_unique_by_score(
        [
            ("一线城市", salary_rank + education_rank + experience_rank + total_rank * 1.8),
            ("二线城市", salary_rank * 0.75 + education_rank * 0.75 + experience_rank * 0.75 + total_rank * 0.25),
            ("三线城市", -(salary_rank + education_rank + experience_rank + total_rank * 0.2)),
        ]
    )
    return [mapping[int(label)] for label in raw_labels]


def prototype_scaled_values(scaler):
    prototype_frame = pd.DataFrame(JOB_CLUSTER_PROTOTYPES)[
        ["salary_ave", "education_avg", "experience_avg", "city_num", "total"]
    ]
    return scaler.transform(prototype_frame.to_numpy(dtype=float))


def assign_centers_to_prototypes(centers, prototype_scaled):
    distances = ((centers[:, None, :] - prototype_scaled[None, :, :]) ** 2).sum(axis=2)
    best = None
    for order in permutations(range(len(JOB_CLUSTER_PROTOTYPES))):
        score = sum(distances[center_index, prototype_index] for center_index, prototype_index in enumerate(order))
        if best is None or score < best[0]:
            best = (score, order)
    return {center_index: prototype_index for center_index, prototype_index in enumerate(best[1])}


def kmeans_with_pdf_init(values, scaler):
    prototype_scaled = prototype_scaled_values(scaler)
    model = KMeans(
        n_clusters=len(JOB_CLUSTER_PROTOTYPES),
        init=prototype_scaled,
        n_init=1,
        random_state=42,
        max_iter=300,
    )
    raw_labels = model.fit_predict(values)
    center_to_prototype = assign_centers_to_prototypes(model.cluster_centers_, prototype_scaled)
    labels = [JOB_CLUSTER_PROTOTYPES[center_to_prototype[int(label)]]["label"] for label in raw_labels]
    return labels, model.cluster_centers_


def top_counts(series, n=10):
    return [{"name": str(k), "value": int(v)} for k, v in series.value_counts().head(n).items()]


def dimension_counts(series, n=18):
    return [
        {"name": str(name), "value": int(value)}
        for name, value in series.dropna().value_counts().head(n).items()
    ]


def top_value(series):
    counts = series.value_counts()
    if counts.empty:
        return None
    return str(counts.index[0])


def build_portrait_rows(df, job_group, job_ids):
    dimensions = {
        "overview": {"label": "职位总览", "rows": []},
        "city": {"label": "行政区域", "rows": []},
        "salary": {"label": "薪酬", "rows": []},
        "experience": {"label": "经验要求", "rows": []},
        "education": {"label": "学历要求", "rows": []},
        "company": {"label": "企业", "rows": []},
        "industry": {"label": "行业类别", "rows": []},
    }
    roles = ["控制台选中职位", "层级推荐职位"]
    for index, job_id in enumerate(job_ids[:2]):
        subset = df[df["job_title"] == job_id]
        if subset.empty or job_id not in job_group.index:
            continue
        summary = job_group.loc[job_id]
        base = {
            "jobId": job_id,
            "jobShort": job_id[-6:],
            "role": roles[index] if index < len(roles) else "对比职位",
        }
        overview_items = [
            ("招聘总数", int(summary["total"])),
            ("城市数量", int(summary["city_num"])),
            ("行业数量", int(summary["industry_num"])),
            ("平均薪酬", int(round(float(summary["salary_ave"]) / 100))),
        ]
        for name, value in overview_items:
            dimensions["overview"]["rows"].append({**base, "name": name, "value": value})
        for key, column in [
            ("city", "city"),
            ("salary", "salary_bin"),
            ("experience", "experience"),
            ("education", "education"),
            ("company", "company"),
            ("industry", "company_type"),
        ]:
            for item in top_counts(subset[column], 8):
                dimensions[key]["rows"].append({**base, **item})
    return {
        "jobs": [
            {"jobId": job_id, "jobShort": job_id[-6:], "role": roles[index] if index < len(roles) else "对比职位"}
            for index, job_id in enumerate(job_ids[:2])
        ],
        "dimensions": dimensions,
        "educationLookup": [{"code": code, "value": value} for code, value in EDUCATION_LEVEL.items()],
        "experienceLookup": [{"code": code, "value": value} for code, value in EXPERIENCE_LEVEL.items()],
    }


def build_job_portraits(df, job_group):
    portraits = {}
    grouped_rows = {
        str(job_id): subset
        for job_id, subset in df[df["job_title"].isin(job_group.index)].groupby("job_title", sort=False)
    }
    for job_id, summary in job_group.iterrows():
        job_key = str(job_id)
        subset = grouped_rows[job_key]
        portraits[job_key] = {
            "summary": {
                "job_title": job_key,
                "total": int(summary["total"]),
                "salary": round(float(summary["salary_ave"]), 2),
                "cities": int(summary["city_num"]),
                "industries": int(summary["industry_num"]),
                "companies": int(subset["company"].nunique()),
                "education": round(float(summary["education_avg"]), 2),
                "experience": round(float(summary["experience_avg"]), 2),
                "salaryBox": [
                    round(float(value), 2)
                    for value in subset["median_salary"].quantile([0, 0.25, 0.5, 0.75, 1]).to_list()
                ],
            },
            "dimensions": {
                "city": dimension_counts(subset["city"]),
                "salary": dimension_counts(subset["salary_bin"]),
                "experience": dimension_counts(subset["experience"]),
                "education": dimension_counts(subset["education"]),
                "company": dimension_counts(subset["company"]),
                "industry": dimension_counts(subset["company_type"]),
            },
        }
    return portraits


def build_filter_rows(df, valid_jobs):
    valid = df[df["job_title"].isin(valid_jobs)]
    return [
        [
            str(row.job_title),
            str(row.city),
            str(row.company_type),
            str(row.experience),
            str(row.education),
            str(row.salary_bin),
        ]
        for row in valid[["job_title", "city", "company_type", "experience", "education", "salary_bin"]].itertuples(index=False)
    ]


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
        salary_min=("median_salary", "min"),
        salary_q1=("median_salary", lambda series: series.quantile(0.25)),
        salary_median=("median_salary", "median"),
        salary_q3=("median_salary", lambda series: series.quantile(0.75)),
        salary_max=("median_salary", "max"),
        education_avg=("education_level", "mean"),
        experience_avg=("experience_level", "mean"),
        city_num=("city", "nunique"),
        industry_num=("company_type", "nunique"),
        primary_city=("city", top_value),
        primary_industry=("company_type", top_value),
        primary_experience=("experience", top_value),
        primary_education=("education", top_value),
        primary_salary_bin=("salary_bin", top_value),
        primary_company=("company", top_value),
    )
    job_group = job_group[job_group["total"] >= 10].sort_values("total", ascending=False)
    job_features = job_group[["salary_ave", "education_avg", "experience_avg", "city_num", "total"]]
    job_scaled, job_scaler = robust_scale(job_features)
    job_group["cluster"], job_centers = kmeans_with_pdf_init(job_scaled, job_scaler)
    for index, field in enumerate(["feature_salary", "feature_education", "feature_experience", "feature_city_num", "feature_total"]):
        job_group[field] = job_scaled[:, index]
    coords = tsne_2d(job_scaled)
    job_group["x"] = coords[:, 0]
    job_group["y"] = coords[:, 1]
    job_cluster_records = records(job_group.reset_index())

    valid_job_rows = df[df["job_title"].isin(job_group.index)]
    control_options = {
        "cities": top_counts(valid_job_rows["city"], int(valid_job_rows["city"].nunique())),
        "industries": top_counts(valid_job_rows["company_type"], int(valid_job_rows["company_type"].nunique())),
        "experiences": top_counts(valid_job_rows["experience"], int(valid_job_rows["experience"].nunique())),
        "educations": top_counts(valid_job_rows["education"], int(valid_job_rows["education"].nunique())),
        "salaryBins": [{"name": label, "value": int((valid_job_rows["salary_bin"] == label).sum())} for _, _, label in SALARY_BINS],
        "jobs": [
            {"name": str(job_id), "value": int(row["total"])}
            for job_id, row in job_group.sort_values("total", ascending=False).head(180).iterrows()
        ],
        "maxRecruit": int(job_group["total"].max()),
    }

    matrix_source = job_group.head(36)
    matrix_values, _ = robust_scale(matrix_source[["salary_ave", "education_avg", "experience_avg", "city_num", "total"]])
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

    multi_portrait = build_portrait_rows(df, job_group, default_jobs)
    job_portraits = build_job_portraits(df, job_group)
    filter_rows = build_filter_rows(df, set(job_group.index))

    city_group = df.groupby("city").agg(
        total=("city", "size"),
        salary=("median_salary", "mean"),
        industry_num=("company_type", "nunique"),
        education=("education_level", "mean"),
        experience=("experience_level", "mean"),
    )
    city_activity_values = city_group[["salary", "education", "experience"]].to_numpy(dtype=float)
    city_labels, _ = kmeans(city_activity_values, 3)
    city_center_frame = city_group.assign(raw_cluster=city_labels).groupby("raw_cluster").agg(
        total=("total", "mean"),
        salary=("salary", "mean"),
        education=("education", "mean"),
        experience=("experience", "mean"),
    )
    city_group["cluster"] = city_activity_labels(city_labels, city_center_frame)
    top_city = city_group.sort_values("total", ascending=False).head(1).index[0]
    city_subset = df[df["city"] == top_city]
    city_features_by_city = {}
    for city_name, city_rows in df.groupby("city"):
        city_features_by_city[str(city_name)] = {
            "city": str(city_name),
            "jobs": top_counts(city_rows["job_title"], 10),
            "industries": top_counts(city_rows["company_type"], 10),
        }
    city_features = city_features_by_city.get(str(top_city), {"city": top_city, "jobs": [], "industries": []})
    city_similarity_values, _ = robust_scale(city_group[["salary", "education", "experience"]])
    city_names_for_similarity = city_group.index.to_list()
    city_clusters_for_similarity = city_group["cluster"].to_dict()
    city_similarities = {}
    for index, city_name in enumerate(city_names_for_similarity):
        same_cluster = [
            (other_name, other_index)
            for other_index, other_name in enumerate(city_names_for_similarity)
            if other_name != city_name and city_clusters_for_similarity.get(other_name) == city_clusters_for_similarity.get(city_name)
        ]
        distances = []
        for other_name, other_index in same_cluster:
            distance = float(np.linalg.norm(city_similarity_values[index] - city_similarity_values[other_index]))
            distances.append((other_name, distance))
        if not distances:
            for other_index, other_name in enumerate(city_names_for_similarity):
                if other_name == city_name:
                    continue
                distance = float(np.linalg.norm(city_similarity_values[index] - city_similarity_values[other_index]))
                distances.append((other_name, distance))
        max_distance = max([distance for _, distance in distances] or [1])
        city_similarities[str(city_name)] = [
            {
                "city": str(other_name),
                "similarity": round(float(10 - (distance / max_distance) * 4), 3),
            }
            for other_name, distance in sorted(distances, key=lambda item: item[1])[:10]
        ]

    salary_city_scaled, salary_city_scaler = robust_scale(city_group[["total", "salary", "industry_num", "education"]])
    salary_city_raw_labels, salary_city_centers = kmeans(salary_city_scaled, 3)
    city_group["salary_cluster"] = salary_city_labels(salary_city_raw_labels, salary_city_centers, salary_city_scaler)

    salary_job_scaled, salary_job_scaler = robust_scale(job_group[["salary_ave", "city_num", "education_avg", "experience_avg", "industry_num"]])
    salary_job_raw_labels, salary_job_centers = kmeans(salary_job_scaled, 5)
    job_group["salary_cluster"] = salary_job_labels(salary_job_raw_labels, salary_job_centers, salary_job_scaler)

    salary_patterns = {}
    city_cluster_map = city_group["salary_cluster"].to_dict()
    job_cluster_map = job_group["salary_cluster"].to_dict()
    industry_counts = df.groupby("company_type").agg(
        total=("company_type", "size"),
        salary=("median_salary", "mean"),
        education=("education_level", "mean"),
        experience=("experience_level", "mean"),
    )
    industry_scaled, industry_scaler = robust_scale(industry_counts[["total", "salary", "education"]])
    industry_labels, industry_centers = kmeans(industry_scaled, 4)
    industry_counts["cluster"] = salary_industry_labels(industry_labels, industry_centers, industry_scaler)
    industry_cluster_map = industry_counts["cluster"].to_dict()

    # 以原始招聘记录为统计单元（与 PDF 一致），各维度独立 dropna 防止串位
    pattern_frame = df.copy()
    pattern_frame["city_cluster"] = pattern_frame["city"].map(city_cluster_map)
    pattern_frame["job_cluster"] = pattern_frame["job_title"].map(job_cluster_map)
    pattern_frame["industry_cluster"] = pattern_frame["company_type"].map(industry_cluster_map)

    for key, column in [("city", "city_cluster"), ("job", "job_cluster"), ("industry", "industry_cluster")]:
        table = (
            pattern_frame.dropna(subset=[column, "salary_bin"])
            .groupby([column, "salary_bin"])
            .size()
            .reset_index(name="value")
        )
        salary_patterns[key] = records(table.rename(columns={column: "category"}))

    ring_rows = []
    education_order = {name: index for index, name in enumerate(EDUCATION_LEVEL)}
    experience_order = {name: index for index, name in enumerate(EXPERIENCE_LEVEL)}
    salary_order = {label: index for index, (_, _, label) in enumerate(SALARY_BINS)}

    def append_ring_rows(mode, ring, counts, order_map):
        total = int(counts.sum())
        if total <= 0:
            return
        ordered_names = sorted(counts.index.tolist(), key=lambda name: (order_map.get(str(name), 999), str(name)))
        for name in ordered_names:
            count = int(counts.loc[name])
            ring_rows.append(
                {
                    "mode": mode,
                    "ring": ring,
                    "name": str(name),
                    "count": count,
                    "value": round(count / total * 100, 2),
                }
            )

    mode_order = ["x-xK", "x-xK*N薪", "x-x元/时", "x-x元/天", "x-x元/月", "x-x元/周"]
    for mode in mode_order:
        subset = df[df["salary_mode"] == mode]
        if subset.empty:
            continue
        append_ring_rows(mode, "薪资范围", subset["salary_bin"].value_counts(), salary_order)
        append_ring_rows(mode, "学历要求", subset["education"].value_counts(), education_order)
        append_ring_rows(mode, "经验要求", subset["experience"].value_counts(), experience_order)

    industry_dynamic = industry_counts.reset_index().sort_values("total", ascending=False).reset_index(drop=True)
    industry_dynamic["industry_id"] = np.arange(len(industry_dynamic))

    high_salary = df[df["median_salary"] > df["median_salary"].mean()]
    top_jobs = high_salary["job_title"].value_counts().head(100).index
    job_filtered = high_salary[high_salary["job_title"].isin(top_jobs)]
    top_cities = job_filtered["city"].value_counts().head(14).index
    city_filtered = job_filtered[job_filtered["city"].isin(top_cities)]
    top_education_levels = city_filtered["education_level"].value_counts().sort_index(ascending=False).head(4).index
    emerging_base = city_filtered[city_filtered["education_level"].isin(top_education_levels)]
    total_emerging = max(len(emerging_base), 1)
    city_proportion_lookup = emerging_base["city"].value_counts() / total_emerging
    emerging_rows = []
    for job_id, subset in emerging_base.groupby("job_title"):
        avg_salary = subset["median_salary"].mean()
        job_prop = len(subset) / total_emerging
        city_prop = subset["city"].map(city_proportion_lookup).mean()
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
        "controlOptions": control_options,
        "salaryBins": [label for _, _, label in SALARY_BINS],
        "jobClusters": job_cluster_records,
        "similarityMatrix": {"ids": [job[-6:] for job in ids], "values": matrix},
        "jobProfiles": job_profile_rows,
        "jobPortraits": job_portraits,
        "filterRows": filter_rows,
        "salaryBox": salary_box,
        "bubbles": bubble_rows,
        "multiPortrait": multi_portrait,
        "cityProfiles": records(city_group.reset_index().sort_values("total", ascending=False).head(140)),
        "cityFeatures": city_features,
        "cityFeaturesByCity": city_features_by_city,
        "citySimilarities": city_similarities,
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
