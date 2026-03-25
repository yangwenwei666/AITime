# AI time 社区

一个带数据库存储的论坛 MVP，当前已经支持：

- 首页帖子流
- 分区筛选
- 最热 / 最新 / 最多回复排序
- 邮箱注册与登录
- 匿名用户只读浏览
- 帖子详情查看
- 发布帖子
- 发布评论
- SQLite 持久化存储
- 移动端适配

## 技术栈

- 前端：原生 `HTML + CSS + JavaScript`
- 后端：`Node.js + Express`
- 数据库：`SQLite`

## 本地启动

在项目目录执行：

```bash
npm install
npm start
```

启动后访问：

```text
http://localhost:3000
```

开发模式可以使用：

```bash
npm run dev
```

## Docker 打包

构建镜像：

```bash
docker build -t pulse-community:latest .
```

本地运行：

```bash
docker run --rm -p 3000:3000 -v "$(pwd)/data:/app/data" pulse-community:latest
```

健康检查地址：

```text
http://localhost:3000/healthz
```

## 数据库位置

数据库文件会自动生成在：

```text
./data/forum.db
```

第一次启动时会自动建表并写入一批初始帖子和评论。

如果你使用 Docker 或 Kubernetes，建议把 `/app/data` 挂到持久化存储上。

## 当前已有的接口

- `GET /api/categories`
- `GET /api/stats`
- `GET /api/auth/me`
- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `GET /api/posts`
- `GET /api/posts/:id`
- `POST /api/posts`
- `POST /api/posts/:id/comments`

## Kubernetes 部署

部署清单位于：

[`k8s/`](/Users/yangwenwei/Desktop/codex-project/my-app/test/k8s)

默认包含：

- `Namespace`
- `PersistentVolumeClaim`
- `Deployment`
- `Service`

部署前你需要先修改：

- [k8s/deployment.yaml](/Users/yangwenwei/Desktop/codex-project/my-app/test/k8s/deployment.yaml) 里的镜像地址 `your-registry/pulse-community:latest`
- 如果你的集群需要指定存储类，可以在 [k8s/pvc.yaml](/Users/yangwenwei/Desktop/codex-project/my-app/test/k8s/pvc.yaml) 增加 `storageClassName`

推送镜像后可以执行：

```bash
kubectl apply -k k8s
```

查看状态：

```bash
kubectl -n pulse-community get pods,svc,pvc
```

## Kubernetes 注意事项

- 当前数据库是 `SQLite`，因此 `Deployment` 只建议保留 `1` 个副本
- 如果你准备做多副本高可用，下一步建议把数据库迁到 `MySQL` 或 `PostgreSQL`
- `PVC` 需要集群里有可用的默认 `StorageClass`，否则会一直 `Pending`

## 当前版本定位

这是一个适合继续扩展的论坛基础版，已经具备最核心的数据闭环，但还没有接入：

- 权限系统
- 点赞持久化交互
- 管理后台
- 文件上传
- 消息通知

## 下一步可以继续做

如果你愿意，我下一步可以继续帮你加：

1. 用户系统和登录注册
2. MySQL / PostgreSQL 替换 SQLite
3. Docker 化和 Kubernetes 部署文件
4. 后台管理与内容审核
