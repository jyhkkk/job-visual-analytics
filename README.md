# 多变量招聘数据可视分析系统复现 MVP

这是根据 `../复现设计文档.md` 实现的端到端复现 MVP，技术栈与原作品保持一致：React.js、D3.js、ECharts、Node express、Python、Excel、git。

## 启动

```bash
npm install
npm run preprocess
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

`npm run preprocess` 会读取上级目录的 `JobWanted.xlsx`，生成 `data/processed/dashboard.json`。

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

## 数据

预处理脚本读取上级目录的 `JobWanted.xlsx`，输出 `data/processed/dashboard.json`。脚本复现了说明文档中的核心数据管线：

- 薪酬归一化
- 薪酬区间划分
- 学历/经验编码数值映射
- 职位、城市、行业聚类
- 职位相似度矩阵
- 职位画像、薪酬模式、地域画像、行业动态、新兴职业评分
