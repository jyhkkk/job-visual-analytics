# 多变量招聘数据可视分析系统复现 MVP

这是根据重庆大学唐葆程作品说明文档复现的多变量招聘数据可视分析系统，技术栈与原作品保持一致：React.js、D3.js、ECharts、Node/Express、Python、Excel、Git。

## 启动

仓库已经包含预处理后的 `data/processed/dashboard.json`，所以首次运行不需要原始 Excel 文件：

```bash
npm install
npm run dev
```

启动后打开终端里 Vite 打印的地址，默认是：

```bash
http://127.0.0.1:5174/
```

`npm run dev` 会同时启动两个服务：

- 前端 Vite: `http://127.0.0.1:5174/`
- 后端 API/静态服务: `http://127.0.0.1:3001`

如果 5174 被占用，Vite 会在终端打印新的可访问端口，以终端输出为准。

## 构建后查看

```bash
npm run build
npm run server
```

然后访问：

```bash
http://127.0.0.1:3001
```

如果只想查看已经构建好的静态文件，也可以直接打开：

```bash
open dist/index.html
```

## 重新生成数据

只有在你需要从原始 Excel 重新生成数据时才需要运行预处理。先准备 Python 依赖：

```bash
python3 -m pip install pandas numpy openpyxl scikit-learn
```

默认读取仓库上级目录的 `JobWanted.xlsx`：

```bash
npm run preprocess
```

也可以显式指定 Excel 路径：

```bash
JOBWANTED_XLSX=/absolute/path/to/JobWanted.xlsx npm run preprocess
```

预处理脚本会输出 `data/processed/dashboard.json`。脚本复现了说明文档中的核心数据管线：

- 薪酬归一化
- 薪酬区间划分
- 学历/经验编码数值映射
- 职位、城市、行业聚类
- 职位相似度矩阵
- 职位画像、薪酬模式、地域画像、行业动态、新兴职业评分
