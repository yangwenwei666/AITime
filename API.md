# AI time 社区 API 文档

这份文档不是纯接口清单，也兼顾“接手说明”。

如果后续新线程接手，先记住：

- 当前项目是论坛主项目，不是新闻爬虫、飞书桥接或 OTel 演示
- 线上环境是 `HTTP NodePort`，不是 HTTPS Ingress
- 登录态依赖 Cookie，不是 Token
- 服务端和页面都由同一个 Node 进程提供

## 基础信息

- 线上地址：`http://150.5.131.121:30080`
- 前端帖子分享路径：`/posts/:id`
- 健康检查：`GET /healthz`
- 数据格式：
  - 普通接口：`application/json`
  - 上传接口：`multipart/form-data`

## 认证方式

- 登录成功后，服务端会通过 `Set-Cookie` 写入会话 Cookie：`pulse_session`
- 需要登录的接口，调用时要带上 Cookie
- 匿名用户可以浏览内容，但不能上传、发帖、评论、点赞
- Cookie 默认 `HttpOnly`
- Cookie 是否带 `Secure` 会按请求协议自动判断
- 当前线上是 `HTTP NodePort`，所以不要假设登录态一定带 `Secure`

## 缓存与安全头

公共接口缓存策略：

- `GET /api/categories`：短缓存
- `GET /api/stats`：短缓存
- `GET /api/posts`：短缓存
- `GET /api/posts/:id`：短缓存

用户相关接口缓存策略：

- `GET /api/auth/me`：`Cache-Control: no-store`
- `GET /api/me/dashboard`：`Cache-Control: no-store`
- 登录/注册/退出：`Cache-Control: no-store`

服务端默认会返回这些安全头：

- `Content-Security-Policy`
- `Referrer-Policy`
- `X-Content-Type-Options`
- `X-Frame-Options`
- `Cross-Origin-Opener-Policy`
- `Cross-Origin-Resource-Policy`

写接口还有一层来源校验：

- `POST / PUT / PATCH / DELETE` 请求会检查来源
- 如果来源不可信，会返回 `403`
- 第三方站点不能直接拿浏览器 Cookie 调这个服务做写操作

### curl 调用示例

注册并保存 Cookie：

```bash
curl -c cookie.txt -X POST 'http://150.5.131.121:30080/api/auth/register' \
  -H 'Content-Type: application/json' \
  --data '{
    "email": "demo@example.com",
    "password": "passw0rd123",
    "name": "Demo User"
  }'
```

后续带 Cookie 调用：

```bash
curl -b cookie.txt 'http://150.5.131.121:30080/api/auth/me'
```

## 通用返回

成功时通常直接返回业务对象。

失败时统一返回：

```json
{
  "message": "错误说明"
}
```

常见状态码：

- `200` 请求成功
- `201` 创建成功
- `400` 参数错误
- `401` 未登录
- `403` 来源不受信任
- `404` 资源不存在
- `409` 资源冲突

## 用户认证

### `GET /api/auth/me`

获取当前登录用户。

匿名返回：

```json
{
  "user": null
}
```

登录后返回：

```json
{
  "user": {
    "id": 1,
    "email": "demo@example.com",
    "name": "Demo User",
    "createdAt": "2026-03-18T07:00:00.000Z"
  }
}
```

### `POST /api/auth/register`

注册并自动登录。

请求体：

```json
{
  "email": "demo@example.com",
  "password": "passw0rd123",
  "name": "Demo User"
}
```

说明：

- `name` 可选
- `name` 最多 `40` 个字符
- `password` 至少 8 位

### `POST /api/auth/login`

登录。

请求体：

```json
{
  "email": "demo@example.com",
  "password": "passw0rd123"
}
```

失败时：

- 邮箱不存在或密码错误都会返回同一个提示，避免泄露账号存在性

### `POST /api/auth/logout`

退出登录。

返回：

```json
{
  "ok": true
}
```

## 上传接口

### `POST /api/uploads`

上传单张图片，需要登录。

请求格式：

- `multipart/form-data`
- 字段名：`image`

限制：

- 仅支持 `PNG / JPEG / GIF / WebP`
- 单张最大 `15MB`
- 会校验文件内容和声明类型是否一致
- 只允许已登录用户上传
- 上传后先作为“临时附件”存在，发帖或评论时再绑定

临时附件清理规则：

- 长时间未绑定的附件会被后台清理
- 已绑定到帖子/评论的附件不会被 `DELETE /api/uploads/:id` 删除

示例：

```bash
curl -b cookie.txt -X POST 'http://150.5.131.121:30080/api/uploads' \
  -F image=@/path/to/demo.png
```

返回：

```json
{
  "attachment": {
    "id": 12,
    "name": "demo.png",
    "url": "/uploads/1773817328472-dfd32db5fb5afa73.png",
    "mimeType": "image/png",
    "size": 22003,
    "createdAt": "2026-03-18T07:02:08.473Z"
  }
}
```

### `DELETE /api/uploads/:id`

删除尚未绑定到帖子或评论的临时图片，需要登录。

返回：

```json
{
  "ok": true
}
```

## 社区信息

### `GET /api/categories`

获取分区列表和帖子数。

返回示例：

```json
[
  {
    "id": "all",
    "name": "全部分区",
    "count": 8
  },
  {
    "id": "workflow",
    "name": "工作流实战",
    "count": 1
  },
  {
    "id": "business",
    "name": "产品商业化",
    "count": 5
  }
]
```

当前可用分区：

- `news`：行业资讯
- `models`：模型动态
- `tools`：工具测评
- `workflow`：工作流实战
- `dev`：开发部署
- `business`：产品商业化
- `community`：问答交流

### `GET /api/stats`

获取社区统计。

返回示例：

```json
{
  "members": 12,
  "postsToday": 3,
  "replyRate": 67
}
```

## 个人中心

### `GET /api/me/dashboard`

获取当前登录用户的个人中心数据，需要登录。

返回字段：

- `posts`：自己发布的帖子列表
- `comments`：自己发布的评论列表
- `notifications`：回复提醒列表
- `counts`：三个列表的数量统计

返回示例：

```json
{
  "posts": [
    {
      "id": 6,
      "title": "我的测试帖子",
      "category": "workflow",
      "categoryName": "工作流实战",
      "author": "User One",
      "content": "这是帖子内容",
      "excerpt": "这是帖子内容",
      "likes": 0,
      "replies": 3,
      "createdAt": "2026-03-18T08:54:55.936Z"
    }
  ],
  "comments": [
    {
      "id": 10,
      "postId": 6,
      "postTitle": "我的测试帖子",
      "postCategory": "workflow",
      "postCategoryName": "工作流实战",
      "author": "User One",
      "body": "这是我自己的评论",
      "likes": 0,
      "parentCommentId": null,
      "replyToAuthor": null,
      "attachments": [],
      "createdAt": "2026-03-18T08:56:00.796Z"
    }
  ],
  "notifications": [
    {
      "id": "comment_reply:12",
      "type": "comment_reply",
      "commentId": 12,
      "postId": 6,
      "postTitle": "我的测试帖子",
      "postCategory": "workflow",
      "postCategoryName": "工作流实战",
      "actor": "User Two",
      "body": "这是对你评论的回复",
      "replyToAuthor": "User One",
      "attachments": [],
      "createdAt": "2026-03-18T08:56:16.275Z"
    }
  ],
  "counts": {
    "posts": 1,
    "comments": 1,
    "notifications": 2
  }
}
```

说明：

- `notifications.type = post_comment` 表示别人评论了你的帖子
- `notifications.type = comment_reply` 表示别人回复了你的评论
- 目前是实时列表，没有单独的已读/未读状态
- 这是用户私有接口，不应该做公共缓存

## 帖子接口

### `GET /api/posts`

获取帖子列表。

查询参数：

- `category`：默认 `all`
- `sort`：`hot` | `latest` | `replies`
- `q`：关键词搜索

说明：

- `q` 会做长度裁剪，超长搜索词不会原样进入查询
- 当前还没有分页；接口会直接返回全部匹配帖子
- 数据量继续变大后，优先考虑为这个接口加分页

示例：

```bash
curl 'http://150.5.131.121:30080/api/posts?category=workflow&sort=latest&q=工作流'
```

返回字段：

- `id`
- `title`
- `category`
- `categoryName`
- `author`
- `content`
- `excerpt`
- `likes`
- `replies`
- `createdAt`

### `GET /api/posts/:id`

获取帖子详情。

前端分享链接会直达帖子详情页，例如：

```text
http://150.5.131.121:30080/posts/12
```

返回字段：

- 帖子字段：
  - `id`
  - `title`
  - `category`
  - `categoryName`
  - `author`
  - `content`
  - `excerpt`
  - `likes`
  - `replies`
  - `createdAt`
  - `attachments`
- 评论字段：
  - `id`
  - `author`
  - `body`
  - `likes`
  - `parentCommentId`
  - `attachments`
  - `createdAt`
  - `replies`
  - `replyToAuthor`（仅子评论有）

说明：

- 评论以树形结构返回
- 根评论在 `comments` 数组里
- 子评论挂在父评论的 `replies` 字段下

### `POST /api/posts`

创建帖子，需要登录。

请求体：

```json
{
  "title": "我想讨论一下 AI 工作流",
  "category": "workflow",
  "content": "正文内容",
  "attachmentIds": [12, 13]
}
```

说明：

- `title` 最多 `120` 个字符
- `attachmentIds` 可选
- `content` 最多 `10000` 个字符
- `content` 和 `attachmentIds` 至少要有一项
- `category` 必须是服务端允许的分区 ID
- 返回的是完整帖子详情对象，不是只有新帖子 ID

返回：新创建的完整帖子详情对象

### `POST /api/posts/:id/like`

给帖子点赞，需要登录。

说明：

- 同一登录用户对同一帖子重复点赞只会生效一次
- 这个接口当前没有取消点赞能力

返回：最新帖子详情对象

## 评论接口

### `POST /api/posts/:id/comments`

发表评论或回复评论，需要登录。

普通评论请求体：

```json
{
  "body": "这是评论内容",
  "attachmentIds": [21]
}
```

回复某条评论请求体：

```json
{
  "body": "这是对某条评论的回复",
  "parentCommentId": 10,
  "attachmentIds": []
}
```

说明：

- `body` 和 `attachmentIds` 至少要有一项
- `body` 最多 `3000` 个字符
- `parentCommentId` 可选；传了就是回复评论
- `parentCommentId` 必须属于当前帖子，否则会报错

返回：最新帖子详情对象

### `POST /api/comments/:id/like`

给评论点赞，需要登录。

说明：

- 同一登录用户对同一评论重复点赞只会生效一次
- 这个接口当前没有取消点赞能力

返回：该评论所属帖子的最新详情对象

## 静态资源

### `GET /uploads/:fileName`

访问上传后的图片文件。

示例：

```bash
curl 'http://150.5.131.121:30080/uploads/1773817328472-dfd32db5fb5afa73.png'
```

## 当前建议

- 如果你是前端对接，推荐先走：
  1. 注册/登录
  2. 上传图片，拿到 `attachment.id`
  3. 发帖或评论时把 `attachmentIds` 带上
- 如果你是排查线上问题，优先先看：
  1. `GET /healthz`
  2. `GET /api/auth/me` 的响应头
  3. 登录后 Cookie 是否写入 `pulse_session`
  4. `k8s/deployment.yaml` 当前镜像 tag
- 如果后面要给第三方系统调用，建议下一步再补：
  - Token 鉴权
  - OpenAPI / Swagger
  - 接口版本号，例如 `/api/v1/...`
