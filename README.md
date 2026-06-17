# 多变量招聘数据可视分析系统复现 MVP

这是根据 `../复现设计文档.md` 实现的端到端复现 MVP，技术栈与原作品保持一致：React.js、D3.js、ECharts、Node express、Python、Excel、git。

## 启动

```bash
npm install
npm run preprocess
npm run dev
```

前端默认运行在 `http://127.0.0.1:5173`，后端 API 默认运行在 `http://127.0.0.1:3001`。
`npm run preprocess` 使用 Codex bundled Python，以确保 `pandas`、`numpy` 和 `openpyxl` 可用。

## 构建

```bash
npm run build
npm run server
```

构建后可访问 `http://127.0.0.1:3001` 查看静态版本，`/api/dashboard` 返回预处理后的图表数据。

## 数据

预处理脚本读取上级目录的 `JobWanted.xlsx`，输出 `data/processed/dashboard.json`。脚本复现了说明文档中的核心数据管线：

- 薪酬归一化
- 薪酬区间划分
- 学历/经验编码数值映射
- 职位、城市、行业聚类
- 职位相似度矩阵
- 职位画像、薪酬模式、地域画像、行业动态、新兴职业评分
