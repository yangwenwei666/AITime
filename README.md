# AI time 社区

这是一个单体论坛应用 MVP，用来承载 AI 资讯、工具、工作流和社区讨论。

如果后续有新线程接手，这里先记住一句话：

- 这个仓库当前只包含论坛主项目
- 不包含 `news-spider`、飞书桥接服务、OTel 演示目录等其他项目
- 线上已经部署在 `150.5.131.121:30080`

## 当前能力

- 首页帖子流
- 分区筛选
- 最热 / 最新 / 最多回复排序
- 关键词搜索
- 邮箱注册与登录
- 匿名用户只读浏览
- 帖子详情查看
- 帖子详情分享链接
- 发布帖子
- 发布评论 / 回复评论
- 图片上传与附件绑定
- 点赞
- 个人中心
- SQLite 持久化存储
- 移动端适配

## 技术栈

- 前端：原生 `HTML + CSS + JavaScript`
- 后端：`Node.js + Express`
- 数据库：`SQLite`
- 上传：`multer`
- 部署：`Docker + Kubernetes`

## 项目边界

这个目录就是论坛主项目根目录：

- `/Users/yangwenwei/Desktop/codex-project/my-app/test`

主项目核心文件：

- [server.js](/Users/yangwenwei/Desktop/codex-project/my-app/test/server.js)：唯一后端入口，包含数据库初始化、鉴权、上传、帖子/评论/点赞接口
- [app.js](/Users/yangwenwei/Desktop/codex-project/my-app/test/app.js)：前端状态管理、渲染与交互逻辑
- [index.html](/Users/yangwenwei/Desktop/codex-project/my-app/test/index.html)：页面结构
- [styles.css](/Users/yangwenwei/Desktop/codex-project/my-app/test/styles.css)：样式
- [k8s/](/Users/yangwenwei/Desktop/codex-project/my-app/test/k8s)：Kubernetes 清单
- [Dockerfile](/Users/yangwenwei/Desktop/codex-project/my-app/test/Dockerfile)：构建镜像
- [API.md](/Users/yangwenwei/Desktop/codex-project/my-app/test/API.md)：接口文档

运行产物或不应提交的内容：

- `data/`：SQLite 数据库和上传文件
- `node_modules/`
- `.playwright-cli/`

已经从仓库移除的无关内容：

- `otel-demo/`

## 目录结构

```text
test/
├── server.js
├── app.js
├── index.html
├── styles.css
├── API.md
├── Dockerfile
├── package.json
├── k8s/
└── data/               # 本地运行自动生成，Git 已忽略
```

## 本地启动

首次启动：

```bash
npm install
npm start
```

开发模式：

```bash
npm run dev
```

启动后访问：

```text
http://localhost:3000
```

帖子分享链接格式：

```text
http://localhost:3000/posts/:id
```

例如：

```text
http://localhost:3000/posts/12
```

这个路径支持：

- 直接打开帖子详情
- 浏览器前进 / 后退切换帖子详情弹窗
- 在详情里点击“分享”后复制或调用系统分享

健康检查：

```text
http://localhost:3000/healthz
```

## 数据与存储

默认数据目录：

```text
./data
```

数据库文件：

```text
./data/forum.db
```

上传文件目录：

```text
./data/uploads
```

启动时会自动做这些事：

- 初始化数据库表
- 补历史字段
- 建索引
- 回填部分旧数据
- 在空库时写入一批种子帖子和评论

## 代码里的关键约束

这些约束都在后端里已经实现，改接口前最好先知道：

- 会话 Cookie 名叫 `pulse_session`
- 会话有效期是 `30` 天
- 登录态 Cookie 是否带 `Secure` 由请求协议自动判断
- 写接口会校验 `Origin` / 协议来源，避免跨站写入
- 用户态接口默认 `Cache-Control: no-store`
- 公共列表接口有短缓存
- 单张图片最大 `15MB`
- 仅支持 `PNG / JPEG / GIF / WebP`
- 图片会校验文件内容，不只看扩展名或 `mimeType`
- 标题最大 `120` 字符
- 正文最大 `10000` 字符
- 评论最大 `3000` 字符
- 昵称最大 `40` 字符
- 同一登录用户对同一帖子/评论重复点赞只生效一次

## 当前架构说明

这是一个典型单体应用：

- 浏览器直接请求 Node 服务
- Node 同时提供静态页面和 API
- 数据直接写本地 SQLite
- 图片直接落磁盘
- Kubernetes 只跑 `1` 个副本

这样做的优点是简单、部署快、调试成本低。

缺点也很明确：

- 不能水平扩容
- 数据和文件都绑在单节点持久卷上
- `server.js` 和 `app.js` 文件偏大，继续堆功能会越来越难维护

## Docker 使用

构建镜像：

```bash
docker build -t pulse-community:latest .
```

本地运行：

```bash
docker run --rm -p 3000:3000 -v "$(pwd)/data:/app/data" pulse-community:latest
```

容器内默认环境变量：

- `NODE_ENV=production`
- `PORT=3000`
- `DATA_DIR=/app/data`

## Kubernetes 部署

部署清单位于：

- [k8s/](/Users/yangwenwei/Desktop/codex-project/my-app/test/k8s)

默认资源：

- `Namespace`
- `PersistentVolume`
- `PersistentVolumeClaim`
- `Deployment`
- `Service`

部署命令：

```bash
kubectl apply -k k8s
```

查看状态：

```bash
kubectl -n pulse-community get pods,svc,pvc
```

## 当前线上环境

当前线上信息，后面接手的人可以先从这里排查：

- 线上访问地址：`http://150.5.131.121:30080`
- 帖子分享路径：`http://150.5.131.121:30080/posts/:id`
- 容器镜像仓库：`150.5.131.121:5000`
- Kubernetes namespace：`pulse-community`
- 线上运行方式：`NodePort`

已确认的最新发布镜像标签：

- `150.5.131.121:5000/pulse-community:20260325-cookie-fix`

这次发布时踩过一个关键坑：

- 线上目前不是 HTTPS Ingress，而是 HTTP NodePort
- 所以生产环境里不能简单写死 `Secure` Cookie
- 现在代码已经改成按请求协议自动判断是否带 `Secure`

## 远端部署路径

虚拟机上和这个项目直接相关的路径：

- 源码目录：`/root/pulse-community`
- kubeconfig：`/root/.kube/config`
- Docker 登录配置：`/root/.docker/config.json`

远端历史上就是在这台机器直接做这些事：

1. 解压代码包到 `/root/pulse-community`
2. `docker build`
3. `docker push 150.5.131.121:5000/pulse-community:<tag>`
4. 修改 `k8s/deployment.yaml`
5. `kubectl apply -k k8s`
6. `kubectl rollout status`

## 当前缺点与后续建议

短期内最值得继续做的事：

1. 把 `server.js` 拆成 `auth / uploads / posts / comments / db` 模块
2. 把 `app.js` 拆成 `api / state / render / events`
3. 给 `GET /api/posts` 增加分页
4. 增加自动化测试
5. 如果要多副本，先把 SQLite 换成 `MySQL` 或 `PostgreSQL`

## 相关文档

- 接口文档：[API.md](/Users/yangwenwei/Desktop/codex-project/my-app/test/API.md)
- 部署清单：[k8s/](/Users/yangwenwei/Desktop/codex-project/my-app/test/k8s)
