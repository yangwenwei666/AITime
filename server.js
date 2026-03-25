const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const Database = require("better-sqlite3");
const express = require("express");
const multer = require("multer");

const app = express();
const PORT = process.env.PORT || 3000;
const NODE_ENV = process.env.NODE_ENV || "development";
const SESSION_COOKIE_SECURE_MODE = process.env.SESSION_COOKIE_SECURE || "auto";
const SESSION_COOKIE = "pulse_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const SESSION_CLEANUP_INTERVAL_MS = 15 * 60 * 1000;
const STALE_UPLOAD_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_UPLOAD_SIZE_MB = 15;
const MAX_JSON_BODY = "1mb";
const MAX_QUERY_LENGTH = 100;
const MAX_NAME_LENGTH = 40;
const MAX_TITLE_LENGTH = 120;
const MAX_POST_CONTENT_LENGTH = 10000;
const MAX_COMMENT_BODY_LENGTH = 3000;
const CACHE_TTL_MS = {
  categories: 10 * 1000,
  stats: 10 * 1000,
  posts: 5 * 1000,
  postDetail: 3 * 1000,
};
const dataDir = process.env.DATA_DIR || path.join(__dirname, "data");
const dbPath = path.join(dataDir, "forum.db");
const uploadDir = path.join(dataDir, "uploads");

fs.mkdirSync(dataDir, { recursive: true });
fs.mkdirSync(uploadDir, { recursive: true });

const db = new Database(dbPath);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
const responseCache = new Map();
let lastSessionCleanupAt = 0;
let lastPendingUploadCleanupAt = 0;

const categories = [
  { id: "news", name: "行业资讯" },
  { id: "models", name: "模型动态" },
  { id: "tools", name: "工具测评" },
  { id: "workflow", name: "工作流实战" },
  { id: "dev", name: "开发部署" },
  { id: "business", name: "产品商业化" },
  { id: "community", name: "问答交流" },
];

const legacyCategoryMap = {
  product: "business",
  frontend: "dev",
  ai: "workflow",
  startup: "business",
  jobs: "community",
};

const seedPosts = [
  {
    title: "AI 产品冷启动阶段，应该先做工作流还是先做社区内容？",
    category: "business",
    author: "Yuna",
    likes: 42,
    content:
      "我们现在有一个早期的 AI 工具，核心功能已经能用，但产品还没有形成稳定复访。团队内部在争论要不要投入精力先做模板库、案例区和讨论区，还是继续把工作流打磨得更深。想听听大家有没有踩过类似的坑，尤其是从 0 到 1 阶段，社区到底该什么时候上。",
    createdAt: "2026-03-17T09:42:00.000Z",
    comments: [
      {
        author: "Mika",
        body: "如果主功能还没有形成重复使用场景，我会先把工作流打透，再让社区承接最佳实践。",
        createdAt: "2026-03-17T09:55:00.000Z",
      },
      {
        author: "Rex",
        body: "可以先做轻量社区，比如案例帖和问题求助，不一定一开始就做完整论坛。",
        createdAt: "2026-03-17T10:04:00.000Z",
      },
    ],
  },
  {
    title: "大家会怎么设计一个更克制的个人主页信息架构？",
    category: "business",
    author: "Soren",
    likes: 31,
    content:
      "最近在重做自己的主页，发现很多独立开发者主页堆了太多链接、项目和社媒入口。我的目标是让访问者在 10 秒内理解我是谁、最近在做什么、有什么代表作，以及如何联系到我。你们会怎么裁剪模块顺序？",
    createdAt: "2026-03-17T09:14:00.000Z",
    comments: [
      {
        author: "Aki",
        body: "首屏只留一句定位、一个代表项目和一个 CTA，剩下的内容让用户滚动时慢慢理解。",
        createdAt: "2026-03-17T09:36:00.000Z",
      },
    ],
  },
  {
    title: "用原生 CSS 做复杂界面，现在还有必要引入重量级 UI 库吗？",
    category: "dev",
    author: "Noah",
    likes: 58,
    content:
      "我们团队准备重构 B 端控制台。以前默认会上 UI 框架，但这次设计风格更强调定制感。问题是如果全靠原生 CSS 和少量基础组件，长期维护是否反而更贵？想听听大家在真实项目里的取舍。",
    createdAt: "2026-03-17T08:48:00.000Z",
    comments: [
      {
        author: "Lena",
        body: "如果设计系统成熟，基础组件自建是值得的。关键是别让每个页面自己发明一套规则。",
        createdAt: "2026-03-17T09:01:00.000Z",
      },
      {
        author: "Finn",
        body: "重量级 UI 库的问题不是不能改，而是你会长期跟它的设计债打架。",
        createdAt: "2026-03-17T09:07:00.000Z",
      },
      {
        author: "June",
        body: "第一版建议轻装上阵，把 token 和组件边界定义清楚。",
        createdAt: "2026-03-17T09:13:00.000Z",
      },
    ],
  },
  {
    title: "独立开发产品上线后，第一批 100 个用户是怎么来的？",
    category: "business",
    author: "Kai",
    likes: 76,
    content:
      "最近看到很多项目在 X 和 Product Hunt 上拿到一波关注，但后续增长断掉。我更想知道那些真正拿到前 100 个用户的人是怎么一步步做出来的，是内容、社群、私域还是产品本身的裂变？欢迎讲具体动作。",
    createdAt: "2026-03-17T08:15:00.000Z",
    comments: [
      {
        author: "Tao",
        body: "我最有效的方式是写构建过程和失败记录，这种内容比单纯发产品链接转化更高。",
        createdAt: "2026-03-17T08:30:00.000Z",
      },
      {
        author: "Vivi",
        body: "第一批用户很多来自你已经身处的圈子，关键是沟通方式不要像投广告。",
        createdAt: "2026-03-17T08:43:00.000Z",
      },
    ],
  },
  {
    title: "有没有适合初创团队的远程协作节奏模板？",
    category: "community",
    author: "Iris",
    likes: 19,
    content:
      "团队准备转为完全远程，但又担心信息同步成本飙升。我们现在最怕的是一上来就把流程搞复杂。有没有适合小团队、能兼顾异步和少量同步会议的协作节奏可以参考？",
    createdAt: "2026-03-17T07:42:00.000Z",
    comments: [
      {
        author: "Hank",
        body: "每天异步站会 + 每周一次决策会，很多小团队其实已经够用了。",
        createdAt: "2026-03-17T08:05:00.000Z",
      },
    ],
  },
];

function nowIso() {
  return new Date().toISOString();
}

function toIsoString(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? nowIso() : date.toISOString();
}

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function buildCacheControl(ttlMs) {
  const maxAge = Math.max(1, Math.floor(ttlMs / 1000));
  return `public, max-age=${maxAge}, stale-while-revalidate=${Math.max(5, maxAge)}`;
}

function getCachedValue(key) {
  const cached = responseCache.get(key);
  if (!cached) return null;
  if (cached.expiresAt <= Date.now()) {
    responseCache.delete(key);
    return null;
  }

  return cached.value;
}

function setCachedValue(key, value, ttlMs) {
  responseCache.set(key, {
    value,
    expiresAt: Date.now() + ttlMs,
  });
}

function clearPublicCache() {
  responseCache.clear();
}

function sendCachedJson(res, key, ttlMs, factory) {
  const cacheControl = buildCacheControl(ttlMs);
  const cached = getCachedValue(key);

  res.setHeader("Cache-Control", cacheControl);
  if (cached) {
    res.setHeader("X-Cache", "HIT");
    res.json(cached);
    return;
  }

  const value = factory();
  setCachedValue(key, value, ttlMs);
  res.setHeader("X-Cache", "MISS");
  res.json(value);
}

function defaultNameFromEmail(email) {
  return email.split("@")[0] || "新用户";
}

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const passwordHash = crypto.scryptSync(password, salt, 64).toString("hex");
  return { salt, passwordHash };
}

function createSession(userId) {
  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();

  db.prepare(`
    INSERT INTO sessions (token, user_id, expires_at, created_at)
    VALUES (?, ?, ?, ?)
  `).run(token, userId, expiresAt, nowIso());

  return { token, expiresAt };
}

function serializeCookie(name, value, options = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`];

  if (options.httpOnly) parts.push("HttpOnly");
  if (options.sameSite) parts.push(`SameSite=${options.sameSite}`);
  if (options.path) parts.push(`Path=${options.path}`);
  if (options.expires) parts.push(`Expires=${options.expires.toUTCString()}`);
  if (options.maxAge) parts.push(`Max-Age=${options.maxAge}`);
  if (options.secure) parts.push("Secure");

  return parts.join("; ");
}

function shouldUseSecureCookie(request) {
  if (SESSION_COOKIE_SECURE_MODE === "always") {
    return true;
  }

  if (SESSION_COOKIE_SECURE_MODE === "never") {
    return false;
  }

  const forwardedProto = String(request.headers["x-forwarded-proto"] || "")
    .split(",")[0]
    .trim()
    .toLowerCase();

  return Boolean(request.socket?.encrypted) || forwardedProto === "https";
}

function setSessionCookie(req, res, token, expiresAt) {
  res.setHeader(
    "Set-Cookie",
    serializeCookie(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "Lax",
      path: "/",
      expires: new Date(expiresAt),
      secure: shouldUseSecureCookie(req),
    }),
  );
}

function clearSessionCookie(req, res) {
  res.setHeader(
    "Set-Cookie",
    serializeCookie(SESSION_COOKIE, "", {
      httpOnly: true,
      sameSite: "Lax",
      path: "/",
      expires: new Date(0),
      secure: shouldUseSecureCookie(req),
    }),
  );
}

function parseCookies(cookieHeader = "") {
  return cookieHeader.split(";").reduce((acc, item) => {
    const [name, ...rest] = item.trim().split("=");
    if (!name) return acc;
    acc[name] = decodeURIComponent(rest.join("=") || "");
    return acc;
  }, {});
}

function sanitizeUser(row) {
  if (!row) return null;

  return {
    id: row.id,
    email: row.email,
    name: row.name,
    createdAt: toIsoString(row.created_at),
  };
}

function uniqueUploadName(originalName = "image") {
  const ext = path.extname(originalName) || ".png";
  return `${Date.now()}-${crypto.randomBytes(8).toString("hex")}${ext.toLowerCase()}`;
}

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadDir),
    filename: (_req, file, cb) => cb(null, uniqueUploadName(file.originalname)),
  }),
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith("image/")) {
      cb(new Error("只支持上传图片文件。"));
      return;
    }

    cb(null, true);
  },
  limits: {
    fileSize: MAX_UPLOAD_SIZE_MB * 1024 * 1024,
  },
});

function cleanupExpiredSessions({ force = false } = {}) {
  const now = Date.now();
  if (!force && now - lastSessionCleanupAt < SESSION_CLEANUP_INTERVAL_MS) {
    return;
  }

  lastSessionCleanupAt = now;
  db.prepare("DELETE FROM sessions WHERE datetime(expires_at) <= datetime(?)").run(nowIso());
}

function cleanupStalePendingUploads({ force = false } = {}) {
  const now = Date.now();
  if (!force && now - lastPendingUploadCleanupAt < STALE_UPLOAD_TTL_MS) {
    return;
  }

  lastPendingUploadCleanupAt = now;
  const cutoff = new Date(now - STALE_UPLOAD_TTL_MS).toISOString();
  const staleUploads = db
    .prepare(`
      SELECT id, file_name
      FROM attachments
      WHERE target_type IS NULL AND datetime(created_at) <= datetime(?)
    `)
    .all(cutoff);

  if (!staleUploads.length) {
    return;
  }

  const deleteAttachment = db.prepare("DELETE FROM attachments WHERE id = ?");
  const removeStaleUploads = db.transaction((rows) => {
    for (const row of rows) {
      deleteAttachment.run(row.id);
    }
  });

  removeStaleUploads(staleUploads);

  for (const upload of staleUploads) {
    fs.rmSync(path.join(uploadDir, upload.file_name), { force: true });
  }
}

function sanitizeSearchQuery(value) {
  return String(value || "")
    .trim()
    .slice(0, MAX_QUERY_LENGTH);
}

function normalizeTrimmedText(value) {
  return String(value || "").trim();
}

function detectImageMimeType(filePath) {
  const bytes = fs.readFileSync(filePath);
  if (!bytes.length) {
    return null;
  }

  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  if (
    bytes.length >= 6 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return "image/gif";
  }

  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }

  return null;
}

function ensureUploadMatchesFileSignature(file) {
  if (!file?.path) {
    return;
  }

  const detectedMimeType = detectImageMimeType(file.path);
  if (!detectedMimeType) {
    fs.rmSync(file.path, { force: true });
    throw new Error("上传文件不是受支持的图片格式。");
  }

  if (file.mimetype !== detectedMimeType) {
    fs.rmSync(file.path, { force: true });
    throw new Error("上传文件类型与内容不匹配，请重新选择图片。");
  }
}

function isTrustedWriteOrigin(request) {
  const origin = request.headers.origin;
  if (!origin) {
    return true;
  }

  try {
    return new URL(origin).host === request.headers.host;
  } catch {
    return false;
  }
}

function sendPrivateJson(response, payload) {
  response.setHeader("Cache-Control", "no-store");
  response.json(payload);
}

function initializeDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      token TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      user_id INTEGER DEFAULT NULL,
      author TEXT NOT NULL,
      content TEXT NOT NULL,
      likes INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL,
      user_id INTEGER DEFAULT NULL,
      author TEXT NOT NULL,
      body TEXT NOT NULL,
      likes INTEGER NOT NULL DEFAULT 0,
      parent_comment_id INTEGER DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_user_id INTEGER NOT NULL,
      original_name TEXT NOT NULL,
      file_name TEXT NOT NULL,
      url TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size INTEGER NOT NULL,
      target_type TEXT DEFAULT NULL,
      target_id INTEGER DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS post_likes (
      post_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (post_id, user_id),
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS comment_likes (
      comment_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (comment_id, user_id),
      FOREIGN KEY (comment_id) REFERENCES comments(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_posts_category_created_at ON posts(category, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_posts_created_at ON posts(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_comments_post_id_created_at ON comments(post_id, created_at ASC);
    CREATE INDEX IF NOT EXISTS idx_comments_parent_comment_id ON comments(parent_comment_id);
    CREATE INDEX IF NOT EXISTS idx_attachments_target ON attachments(target_type, target_id);
    CREATE INDEX IF NOT EXISTS idx_post_likes_user_id ON post_likes(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_comment_likes_user_id ON comment_likes(user_id, created_at DESC);
  `);

  const postColumns = new Set(db.prepare("PRAGMA table_info(posts)").all().map((column) => column.name));
  const commentColumns = new Set(db.prepare("PRAGMA table_info(comments)").all().map((column) => column.name));
  if (!postColumns.has("user_id")) {
    db.exec("ALTER TABLE posts ADD COLUMN user_id INTEGER DEFAULT NULL");
  }

  if (!commentColumns.has("likes")) {
    db.exec("ALTER TABLE comments ADD COLUMN likes INTEGER NOT NULL DEFAULT 0");
  }

  if (!commentColumns.has("parent_comment_id")) {
    db.exec("ALTER TABLE comments ADD COLUMN parent_comment_id INTEGER DEFAULT NULL");
  }

  if (!commentColumns.has("user_id")) {
    db.exec("ALTER TABLE comments ADD COLUMN user_id INTEGER DEFAULT NULL");
  }

  const migrateCategories = db.transaction(() => {
    const updateCategory = db.prepare("UPDATE posts SET category = ? WHERE category = ?");
    for (const [legacyId, currentId] of Object.entries(legacyCategoryMap)) {
      updateCategory.run(currentId, legacyId);
    }
  });

  migrateCategories();

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_posts_user_id_created_at ON posts(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_comments_user_id_created_at ON comments(user_id, created_at DESC);
  `);

  const backfillOwnership = db.transaction(() => {
    db.exec(`
      UPDATE posts
      SET user_id = (
        SELECT users.id
        FROM users
        WHERE users.name = posts.author
        LIMIT 1
      )
      WHERE user_id IS NULL;

      UPDATE comments
      SET user_id = (
        SELECT users.id
        FROM users
        WHERE users.name = comments.author
        LIMIT 1
      )
      WHERE user_id IS NULL;
    `);
  });

  backfillOwnership();

  const postCount = db.prepare("SELECT COUNT(*) AS count FROM posts").get().count;
  if (postCount > 0) {
    return;
  }

  const insertPost = db.prepare(`
    INSERT INTO posts (title, category, user_id, author, content, likes, created_at)
    VALUES (@title, @category, @userId, @author, @content, @likes, @createdAt)
  `);

  const insertComment = db.prepare(`
    INSERT INTO comments (post_id, user_id, author, body, likes, parent_comment_id, created_at)
    VALUES (@postId, @userId, @author, @body, @likes, @parentCommentId, @createdAt)
  `);

  const seed = db.transaction(() => {
    for (const post of seedPosts) {
      const result = insertPost.run({
        ...post,
        userId: null,
      });
      for (const comment of post.comments) {
        insertComment.run({
          postId: result.lastInsertRowid,
          userId: null,
          author: comment.author,
          body: comment.body,
          likes: comment.likes || 0,
          parentCommentId: comment.parentCommentId ?? null,
          createdAt: comment.createdAt,
        });
      }
    }
  });

  seed();
}

function excerpt(content) {
  return content.length > 72 ? `${content.slice(0, 72)}...` : content;
}

function normalizePost(row) {
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    categoryName: categories.find((item) => item.id === row.category)?.name ?? "未分类",
    author: row.author,
    content: row.content,
    excerpt: excerpt(row.content),
    likes: row.likes,
    replies: row.replies,
    createdAt: toIsoString(row.created_at),
  };
}

function normalizeComment(row) {
  return {
    id: row.id,
    author: row.author,
    body: row.body,
    likes: row.likes || 0,
    parentCommentId: row.parent_comment_id || null,
    attachments: row.attachments || [],
    createdAt: toIsoString(row.created_at),
    replies: [],
  };
}

function normalizeAttachment(row) {
  return {
    id: row.id,
    name: row.original_name,
    url: row.url,
    mimeType: row.mime_type,
    size: row.size,
    createdAt: toIsoString(row.created_at),
  };
}

function userOwnershipWhere(alias) {
  return `(${alias}.user_id = @userId OR (${alias}.user_id IS NULL AND ${alias}.author = @userName))`;
}

function listAttachmentsForTarget(targetType, targetIds) {
  if (!targetIds.length) {
    return new Map();
  }

  const placeholders = targetIds.map(() => "?").join(",");
  const rows = db
    .prepare(`
      SELECT *
      FROM attachments
      WHERE target_type = ? AND target_id IN (${placeholders})
      ORDER BY id ASC
    `)
    .all(targetType, ...targetIds);

  return rows.reduce((acc, row) => {
    const list = acc.get(row.target_id) || [];
    list.push(normalizeAttachment(row));
    acc.set(row.target_id, list);
    return acc;
  }, new Map());
}

function claimAttachments({ attachmentIds, ownerUserId, targetType, targetId }) {
  if (!attachmentIds.length) {
    return;
  }

  const numericIds = [...new Set(attachmentIds.map((item) => Number(item)).filter(Boolean))];
  if (!numericIds.length) {
    return;
  }

  const placeholders = numericIds.map(() => "?").join(",");
  const rows = db
    .prepare(`
      SELECT id
      FROM attachments
      WHERE owner_user_id = ? AND target_type IS NULL AND id IN (${placeholders})
    `)
    .all(ownerUserId, ...numericIds);

  if (rows.length !== numericIds.length) {
    throw new Error("部分图片不可用，请重新上传后再试。");
  }

  db.prepare(`
    UPDATE attachments
    SET target_type = ?, target_id = ?
    WHERE owner_user_id = ? AND id IN (${placeholders})
  `).run(targetType, targetId, ownerUserId, ...numericIds);
}

function nestComments(rows) {
  const commentMap = new Map();
  const roots = [];

  for (const row of rows) {
    commentMap.set(row.id, normalizeComment(row));
  }

  for (const row of rows) {
    const comment = commentMap.get(row.id);
    if (comment.parentCommentId && commentMap.has(comment.parentCommentId)) {
      const parent = commentMap.get(comment.parentCommentId);
      comment.replyToAuthor = parent.author;
      parent.replies.push(comment);
      continue;
    }

    roots.push(comment);
  }

  return roots;
}

function listPosts({ category = "all", sort = "hot", q = "" }) {
  const where = [];
  const params = {};

  if (category !== "all") {
    where.push("p.category = @category");
    params.category = category;
  }

  if (q.trim()) {
    where.push("(p.title LIKE @query OR p.content LIKE @query OR p.author LIKE @query)");
    params.query = `%${q.trim()}%`;
  }

  const orderBy =
    sort === "latest"
      ? "datetime(p.created_at) DESC"
      : sort === "replies"
        ? "replies DESC, datetime(p.created_at) DESC"
        : "(p.likes + replies) DESC, datetime(p.created_at) DESC";

  const rows = db
    .prepare(`
      SELECT
        p.*,
        COUNT(c.id) AS replies
      FROM posts p
      LEFT JOIN comments c ON c.post_id = p.id
      ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
      GROUP BY p.id
      ORDER BY ${orderBy}
    `)
    .all(params);

  return rows.map(normalizePost);
}

function getPostById(postId) {
  const post = db
    .prepare(`
      SELECT
        p.*,
        COUNT(c.id) AS replies
      FROM posts p
      LEFT JOIN comments c ON c.post_id = p.id
      WHERE p.id = ?
      GROUP BY p.id
    `)
    .get(postId);

  if (!post) {
    return null;
  }

  const comments = db
    .prepare(`
      SELECT id, author, body, likes, parent_comment_id, created_at
      FROM comments
      WHERE post_id = ?
      ORDER BY datetime(created_at) ASC
    `)
    .all(postId);

  const postAttachments = listAttachmentsForTarget("post", [postId]).get(postId) || [];
  const commentAttachments = listAttachmentsForTarget(
    "comment",
    comments.map((comment) => comment.id),
  );
  const commentRows = comments.map((comment) => ({
    ...comment,
    attachments: commentAttachments.get(comment.id) || [],
  }));

  return {
    ...normalizePost(post),
    attachments: postAttachments,
    comments: nestComments(commentRows),
  };
}

function listCategoryStats() {
  const categoryCounts = new Map(
    db
      .prepare(`
        SELECT category, COUNT(*) AS count
        FROM posts
        GROUP BY category
      `)
      .all()
      .map((row) => [row.category, row.count]),
  );

  return categories.map((category) => ({
    id: category.id,
    name: category.name,
    count: categoryCounts.get(category.id) || 0,
  }));
}

function listUserPosts(user) {
  const rows = db
    .prepare(`
      SELECT
        p.*,
        COUNT(c.id) AS replies
      FROM posts p
      LEFT JOIN comments c ON c.post_id = p.id
      WHERE ${userOwnershipWhere("p")}
      GROUP BY p.id
      ORDER BY datetime(p.created_at) DESC
    `)
    .all({
      userId: user.id,
      userName: user.name,
    });

  return rows.map(normalizePost);
}

function listUserComments(user) {
  const rows = db
    .prepare(`
      SELECT
        c.id,
        c.post_id,
        c.author,
        c.body,
        c.likes,
        c.parent_comment_id,
        c.created_at,
        p.title AS post_title,
        p.category AS post_category,
        parent.author AS parent_author
      FROM comments c
      JOIN posts p ON p.id = c.post_id
      LEFT JOIN comments parent ON parent.id = c.parent_comment_id
      WHERE ${userOwnershipWhere("c")}
      ORDER BY datetime(c.created_at) DESC
    `)
    .all({
      userId: user.id,
      userName: user.name,
    });

  const attachments = listAttachmentsForTarget(
    "comment",
    rows.map((row) => row.id),
  );

  return rows.map((row) => ({
    id: row.id,
    postId: row.post_id,
    postTitle: row.post_title,
    postCategory: row.post_category,
    postCategoryName: categories.find((item) => item.id === row.post_category)?.name ?? "未分类",
    author: row.author,
    body: row.body,
    likes: row.likes || 0,
    parentCommentId: row.parent_comment_id || null,
    replyToAuthor: row.parent_author || null,
    attachments: attachments.get(row.id) || [],
    createdAt: toIsoString(row.created_at),
  }));
}

function listReplyNotifications(user) {
  const rows = db
    .prepare(`
      SELECT *
      FROM (
      SELECT
        'post_comment' AS type,
        c.id AS comment_id,
        c.post_id,
        c.author AS actor,
        c.body,
        c.created_at,
        p.title AS post_title,
        p.category AS post_category,
        NULL AS reply_to_author
      FROM comments c
      JOIN posts p ON p.id = c.post_id
      WHERE ${userOwnershipWhere("p")}
        AND c.author != @userName
        AND c.parent_comment_id IS NULL

      UNION ALL

      SELECT
        'comment_reply' AS type,
        c.id AS comment_id,
        c.post_id,
        c.author AS actor,
        c.body,
        c.created_at,
        p.title AS post_title,
        p.category AS post_category,
        parent.author AS reply_to_author
      FROM comments c
      JOIN comments parent ON parent.id = c.parent_comment_id
      JOIN posts p ON p.id = c.post_id
      WHERE ${userOwnershipWhere("parent")}
        AND c.author != @userName

      )
      ORDER BY datetime(created_at) DESC
      LIMIT 50
    `)
    .all({
      userId: user.id,
      userName: user.name,
    });

  const attachments = listAttachmentsForTarget(
    "comment",
    rows.map((row) => row.comment_id),
  );

  return rows.map((row) => ({
    id: `${row.type}:${row.comment_id}`,
    type: row.type,
    commentId: row.comment_id,
    postId: row.post_id,
    postTitle: row.post_title,
    postCategory: row.post_category,
    postCategoryName: categories.find((item) => item.id === row.post_category)?.name ?? "未分类",
    actor: row.actor,
    body: row.body,
    replyToAuthor: row.reply_to_author || null,
    attachments: attachments.get(row.comment_id) || [],
    createdAt: toIsoString(row.created_at),
  }));
}

function getCurrentUser(req) {
  const token = parseCookies(req.headers.cookie || "")[SESSION_COOKIE];
  if (!token) return null;

  cleanupExpiredSessions();

  const user = db
    .prepare(`
      SELECT u.id, u.email, u.name, u.created_at
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token = ? AND datetime(s.expires_at) > datetime(?)
    `)
    .get(token, nowIso());

  return sanitizeUser(user);
}

function requireAuth(req, res, next) {
  if (!req.currentUser) {
    res.status(401).json({ message: "请先注册或登录后再继续。" });
    return;
  }

  next();
}

initializeDatabase();
cleanupExpiredSessions({ force: true });
cleanupStalePendingUploads({ force: true });

app.disable("x-powered-by");

app.use((req, res, next) => {
  res.setHeader("Content-Security-Policy", "default-src 'self'; script-src 'self'; connect-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'");
  res.setHeader("Referrer-Policy", "same-origin");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  next();
});
app.use(express.json({ limit: MAX_JSON_BODY }));
app.use("/api", (req, res, next) => {
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
    next();
    return;
  }

  if (isTrustedWriteOrigin(req)) {
    next();
    return;
  }

  res.status(403).json({ message: "请求来源不受信任，请刷新页面后重试。" });
});
app.use((req, _res, next) => {
  req.currentUser = getCurrentUser(req);
  next();
});
app.use(
  "/uploads",
  express.static(uploadDir, {
    maxAge: "365d",
    immutable: true,
    etag: true,
    lastModified: true,
  }),
);

app.get("/", (_req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.get("/app.js", (_req, res) => {
  res.sendFile(path.join(__dirname, "app.js"));
});

app.get("/styles.css", (_req, res) => {
  res.sendFile(path.join(__dirname, "styles.css"));
});

app.get("/healthz", (_req, res) => {
  db.prepare("SELECT 1").get();
  res.json({ status: "ok" });
});

app.get("/api/auth/me", (req, res) => {
  sendPrivateJson(res, { user: req.currentUser || null });
});

app.post("/api/auth/register", (req, res) => {
  const email = normalizeEmail(req.body.email);
  const password = String(req.body.password || "");
  const rawName = normalizeTrimmedText(req.body.name);
  const name = rawName || defaultNameFromEmail(email);

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ message: "请输入有效的邮箱地址。" });
    return;
  }

  if (password.length < 8) {
    res.status(400).json({ message: "密码至少需要 8 位。" });
    return;
  }

  if (name.length > MAX_NAME_LENGTH) {
    res.status(400).json({ message: `昵称不能超过 ${MAX_NAME_LENGTH} 个字符。` });
    return;
  }

  const exists = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
  if (exists) {
    res.status(409).json({ message: "该邮箱已经注册，请直接登录。" });
    return;
  }

  const { salt, passwordHash } = hashPassword(password);
  const result = db
    .prepare(`
      INSERT INTO users (email, name, password_hash, password_salt, created_at)
      VALUES (?, ?, ?, ?, ?)
    `)
    .run(email, name, passwordHash, salt, nowIso());

  const { token, expiresAt } = createSession(result.lastInsertRowid);
  setSessionCookie(req, res, token, expiresAt);

  const user = db
    .prepare("SELECT id, email, name, created_at FROM users WHERE id = ?")
    .get(result.lastInsertRowid);

  clearPublicCache();
  res.setHeader("Cache-Control", "no-store");
  res.status(201).json({ user: sanitizeUser(user) });
});

app.post("/api/auth/login", (req, res) => {
  const email = normalizeEmail(req.body.email);
  const password = String(req.body.password || "");

  const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
  if (!user) {
    res.status(401).json({ message: "邮箱或密码不正确。" });
    return;
  }

  const { passwordHash } = hashPassword(password, user.password_salt);
  if (passwordHash !== user.password_hash) {
    res.status(401).json({ message: "邮箱或密码不正确。" });
    return;
  }

  const { token, expiresAt } = createSession(user.id);
  setSessionCookie(req, res, token, expiresAt);
  res.setHeader("Cache-Control", "no-store");
  res.json({ user: sanitizeUser(user) });
});

app.post("/api/auth/logout", (req, res) => {
  const token = parseCookies(req.headers.cookie || "")[SESSION_COOKIE];
  if (token) {
    db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
  }

  clearSessionCookie(req, res);
  sendPrivateJson(res, { ok: true });
});

app.post("/api/uploads", requireAuth, (req, res) => {
  cleanupStalePendingUploads();

  upload.single("image")(req, res, (error) => {
    if (error) {
      if (error.code === "LIMIT_FILE_SIZE") {
        res.status(400).json({ message: `图片不能超过 ${MAX_UPLOAD_SIZE_MB}MB。` });
        return;
      }

      res.status(400).json({ message: error.message || "上传失败，请稍后再试。" });
      return;
    }

    if (!req.file) {
      res.status(400).json({ message: "请选择要上传的图片。" });
      return;
    }

    try {
      ensureUploadMatchesFileSignature(req.file);
    } catch (validationError) {
      res.status(400).json({ message: validationError.message });
      return;
    }

    const url = `/uploads/${req.file.filename}`;
    const result = db
      .prepare(`
        INSERT INTO attachments (
          owner_user_id,
          original_name,
          file_name,
          url,
          mime_type,
          size,
          created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        req.currentUser.id,
        req.file.originalname,
        req.file.filename,
        url,
        req.file.mimetype,
        req.file.size,
        nowIso(),
      );

    const attachment = db.prepare("SELECT * FROM attachments WHERE id = ?").get(result.lastInsertRowid);
    res.status(201).json({ attachment: normalizeAttachment(attachment) });
  });
});

app.delete("/api/uploads/:id", requireAuth, (req, res) => {
  const attachmentId = Number(req.params.id);
  const attachment = db
    .prepare(`
      SELECT *
      FROM attachments
      WHERE id = ? AND owner_user_id = ? AND target_type IS NULL
    `)
    .get(attachmentId, req.currentUser.id);

  if (!attachment) {
    res.status(404).json({ message: "图片不存在或已经被使用。" });
    return;
  }

  db.prepare("DELETE FROM attachments WHERE id = ?").run(attachmentId);
  fs.rmSync(path.join(uploadDir, attachment.file_name), { force: true });
  res.json({ ok: true });
});

app.get("/api/categories", (_req, res) => {
  sendCachedJson(res, "categories", CACHE_TTL_MS.categories, () => {
    const categoryStats = listCategoryStats();
    const totalCount = categoryStats.reduce((sum, category) => sum + category.count, 0);

    return [
      {
        id: "all",
        name: "全部分区",
        count: totalCount,
      },
      ...categoryStats,
    ];
  });
});

app.get("/api/stats", (_req, res) => {
  sendCachedJson(res, "stats", CACHE_TTL_MS.stats, () => {
    const registeredMembers = db.prepare("SELECT COUNT(*) AS count FROM users").get().count;
    const postsToday = db
      .prepare(`
        SELECT COUNT(*) AS count
        FROM posts
        WHERE date(created_at) = date('now', 'localtime')
      `)
      .get().count;
    const postsWithReplies = db
      .prepare(`
        SELECT COUNT(*) AS count
        FROM posts
        WHERE id IN (SELECT DISTINCT post_id FROM comments)
      `)
      .get().count;
    const totalPosts = db.prepare("SELECT COUNT(*) AS count FROM posts").get().count;

    return {
      members: registeredMembers,
      postsToday,
      replyRate: totalPosts ? Math.round((postsWithReplies / totalPosts) * 100) : 0,
    };
  });
});

app.get("/api/me/dashboard", requireAuth, (req, res) => {
  const posts = listUserPosts(req.currentUser);
  const comments = listUserComments(req.currentUser);
  const notifications = listReplyNotifications(req.currentUser);

  sendPrivateJson(res, {
    posts,
    comments,
    notifications,
    counts: {
      posts: posts.length,
      comments: comments.length,
      notifications: notifications.length,
    },
  });
});

app.get("/api/posts", (req, res) => {
  const category = req.query.category || "all";
  const sort = req.query.sort || "hot";
  const q = sanitizeSearchQuery(req.query.q);
  const cacheKey = `posts:${category}:${sort}:${String(q).trim()}`;

  sendCachedJson(res, cacheKey, CACHE_TTL_MS.posts, () =>
    listPosts({
      category,
      sort,
      q,
    }),
  );
});

app.get("/api/posts/:id", (req, res) => {
  const postId = Number(req.params.id);
  const cacheKey = `post:${postId}`;
  const cached = getCachedValue(cacheKey);
  res.setHeader("Cache-Control", buildCacheControl(CACHE_TTL_MS.postDetail));

  if (cached) {
    res.setHeader("X-Cache", "HIT");
    res.json(cached);
    return;
  }

  const post = getPostById(postId);
  if (!post) {
    res.status(404).json({ message: "帖子不存在。" });
    return;
  }

  setCachedValue(cacheKey, post, CACHE_TTL_MS.postDetail);
  res.setHeader("X-Cache", "MISS");
  res.json(post);
});

app.post("/api/posts", requireAuth, (req, res) => {
  const title = normalizeTrimmedText(req.body.title);
  const category = String(req.body.category || "").trim();
  const content = normalizeTrimmedText(req.body.content);
  const attachmentIds = Array.isArray(req.body.attachmentIds) ? req.body.attachmentIds : [];

  if (!title || !category || (!content && !attachmentIds.length)) {
    res.status(400).json({ message: "标题、分区和正文或图片至少需要填写一项。" });
    return;
  }

  if (!categories.some((item) => item.id === category)) {
    res.status(400).json({ message: "分区不存在。" });
    return;
  }

  if (title.length > MAX_TITLE_LENGTH) {
    res.status(400).json({ message: `标题不能超过 ${MAX_TITLE_LENGTH} 个字符。` });
    return;
  }

  if (content.length > MAX_POST_CONTENT_LENGTH) {
    res.status(400).json({ message: `正文不能超过 ${MAX_POST_CONTENT_LENGTH} 个字符。` });
    return;
  }

  const result = db
    .prepare(`
      INSERT INTO posts (title, category, user_id, author, content, likes, created_at)
      VALUES (?, ?, ?, ?, ?, 0, ?)
    `)
    .run(title, category, req.currentUser.id, req.currentUser.name, content, nowIso());

  try {
    claimAttachments({
      attachmentIds,
      ownerUserId: req.currentUser.id,
      targetType: "post",
      targetId: Number(result.lastInsertRowid),
    });
  } catch (error) {
    db.prepare("DELETE FROM posts WHERE id = ?").run(result.lastInsertRowid);
    res.status(400).json({ message: error.message });
    return;
  }

  const post = getPostById(Number(result.lastInsertRowid));
  clearPublicCache();
  res.status(201).json(post);
});

app.post("/api/posts/:id/comments", requireAuth, (req, res) => {
  const postId = Number(req.params.id);
  const body = normalizeTrimmedText(req.body.body);
  const parentCommentId = req.body.parentCommentId ? Number(req.body.parentCommentId) : null;
  const attachmentIds = Array.isArray(req.body.attachmentIds) ? req.body.attachmentIds : [];

  if (!body && !attachmentIds.length) {
    res.status(400).json({ message: "评论内容或图片至少需要一项。" });
    return;
  }

  if (body.length > MAX_COMMENT_BODY_LENGTH) {
    res.status(400).json({ message: `评论不能超过 ${MAX_COMMENT_BODY_LENGTH} 个字符。` });
    return;
  }

  const exists = db.prepare("SELECT id FROM posts WHERE id = ?").get(postId);
  if (!exists) {
    res.status(404).json({ message: "帖子不存在。" });
    return;
  }

  if (parentCommentId) {
    const parentComment = db
      .prepare("SELECT id, post_id FROM comments WHERE id = ?")
      .get(parentCommentId);

    if (!parentComment || parentComment.post_id !== postId) {
      res.status(400).json({ message: "回复的评论不存在。" });
      return;
    }
  }

  const result = db.prepare(`
      INSERT INTO comments (post_id, user_id, author, body, likes, parent_comment_id, created_at)
      VALUES (?, ?, ?, ?, 0, ?, ?)
    `).run(postId, req.currentUser.id, req.currentUser.name, body, parentCommentId, nowIso());

  try {
    claimAttachments({
      attachmentIds,
      ownerUserId: req.currentUser.id,
      targetType: "comment",
      targetId: Number(result.lastInsertRowid),
    });
  } catch (error) {
    db.prepare("DELETE FROM comments WHERE id = ?").run(result.lastInsertRowid);
    res.status(400).json({ message: error.message });
    return;
  }

  clearPublicCache();
  res.status(201).json(getPostById(postId));
});

app.post("/api/posts/:id/like", requireAuth, (req, res) => {
  const postId = Number(req.params.id);
  const post = db.prepare("SELECT id FROM posts WHERE id = ?").get(postId);

  if (!post) {
    res.status(404).json({ message: "帖子不存在。" });
    return;
  }

  const inserted = db
    .prepare(`
      INSERT OR IGNORE INTO post_likes (post_id, user_id, created_at)
      VALUES (?, ?, ?)
    `)
    .run(postId, req.currentUser.id, nowIso());

  if (inserted.changes) {
    db.prepare("UPDATE posts SET likes = likes + 1 WHERE id = ?").run(postId);
    clearPublicCache();
  }

  res.json(getPostById(postId));
});

app.post("/api/comments/:id/like", requireAuth, (req, res) => {
  const commentId = Number(req.params.id);
  const comment = db.prepare("SELECT id, post_id FROM comments WHERE id = ?").get(commentId);

  if (!comment) {
    res.status(404).json({ message: "评论不存在。" });
    return;
  }

  const inserted = db
    .prepare(`
      INSERT OR IGNORE INTO comment_likes (comment_id, user_id, created_at)
      VALUES (?, ?, ?)
    `)
    .run(commentId, req.currentUser.id, nowIso());

  if (inserted.changes) {
    db.prepare("UPDATE comments SET likes = likes + 1 WHERE id = ?").run(commentId);
    clearPublicCache();
  }

  res.json(getPostById(comment.post_id));
});

app.get("*", (_req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.listen(PORT, () => {
  console.log(`AI time 社区已启动: http://localhost:${PORT}`);
});
