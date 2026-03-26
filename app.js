const topicSuggestions = ["# 模型更新速览", "# AI 工具测评", "# 自动化工作流", "# 出海与商业化"];
const SEARCH_DEBOUNCE_MS = 250;

const state = {
  categories: [],
  posts: [],
  activeCategory: "all",
  activeSort: "hot",
  activePostId: null,
  keyword: "",
  activePost: null,
  currentUser: null,
  commentReply: null,
  composerUploads: [],
  commentUploads: [],
  commentDraft: "",
  userDashboard: {
    posts: [],
    comments: [],
    notifications: [],
    counts: {
      posts: 0,
      comments: 0,
      notifications: 0,
    },
  },
  userCenterTab: "notifications",
  mobileAccountMenuOpen: false,
  mobileSearchOpen: false,
  mobileCategoryMenuOpen: false,
};

const categoryList = document.querySelector("#categoryList");
const categoryField = document.querySelector("#categoryField");
const postList = document.querySelector("#postList");
const detailPanel = document.querySelector("#detailPanel");
const sortTabs = document.querySelector("#sortTabs");
const searchInput = document.querySelector("#searchInput");
const mobileSearchToggle = document.querySelector("#mobileSearchToggle");
const openComposer = document.querySelector("#openComposer");
const mobileOpenComposer = document.querySelector("#mobileOpenComposer");
const composer = document.querySelector("#composer");
const submitPost = document.querySelector("#submitPost");
const titleField = document.querySelector("#titleField");
const contentField = document.querySelector("#contentField");
const composerImageInput = document.querySelector("#composerImageInput");
const composerUploadList = document.querySelector("#composerUploadList");
const toggleMobileSidebar = document.querySelector("#toggleMobileSidebar");
const mobileCategoryLabel = document.querySelector("#mobileCategoryLabel");
const mobileCategoryMenu = document.querySelector("#mobileCategoryMenu");
const mobileCategoryList = document.querySelector("#mobileCategoryList");
const sidebar = document.querySelector(".sidebar");
const membersStat = document.querySelector("#membersStat");
const postsTodayStat = document.querySelector("#postsTodayStat");
const replyRateStat = document.querySelector("#replyRateStat");
const loginDialog = document.querySelector("#loginDialog");
const registerDialog = document.querySelector("#registerDialog");
const userCenterDialog = document.querySelector("#userCenterDialog");
const openLogin = document.querySelector("#openLogin");
const openRegister = document.querySelector("#openRegister");
const mobileOpenLogin = document.querySelector("#mobileOpenLogin");
const mobileOpenRegister = document.querySelector("#mobileOpenRegister");
const openUserCenter = document.querySelector("#openUserCenter");
const mobileOpenUserCenter = document.querySelector("#mobileOpenUserCenter");
const userCenterCount = document.querySelector("#userCenterCount");
const mobileUserCenterCount = document.querySelector("#mobileUserCenterCount");
const mobileAccountToggle = document.querySelector("#mobileAccountToggle");
const mobileAccountMenu = document.querySelector("#mobileAccountMenu");
const mobileAccountCount = document.querySelector("#mobileAccountCount");
const closeLogin = document.querySelector("#closeLogin");
const closeRegister = document.querySelector("#closeRegister");
const closeUserCenter = document.querySelector("#closeUserCenter");
const logoutAction = document.querySelector("#logoutAction");
const mobileLogoutAction = document.querySelector("#mobileLogoutAction");
const authStatus = document.querySelector("#authStatus");
const mobileAuthStatus = document.querySelector("#mobileAuthStatus");
const loginForm = document.querySelector("#loginForm");
const registerForm = document.querySelector("#registerForm");
const loginEmail = document.querySelector("#loginEmail");
const loginPassword = document.querySelector("#loginPassword");
const registerName = document.querySelector("#registerName");
const registerEmail = document.querySelector("#registerEmail");
const registerPassword = document.querySelector("#registerPassword");
const composerIdentity = document.querySelector("#composerIdentity");
const detailDialog = document.querySelector("#detailDialog");
const closeDetail = document.querySelector("#closeDetail");
const userCenterTabs = document.querySelector("#userCenterTabs");
const userCenterPanel = document.querySelector("#userCenterPanel");
let postsRequestId = 0;
let postDetailRequestId = 0;
let searchDebounceTimer = null;

function getPostPath(postId) {
  return `/posts/${postId}`;
}

function getPostUrl(postId) {
  return new URL(getPostPath(postId), window.location.origin).toString();
}

function parsePostIdFromPath(pathname = window.location.pathname) {
  const matched = pathname.match(/^\/posts\/(\d+)\/?$/);
  if (!matched) {
    return null;
  }

  return Number(matched[1]);
}

function syncDetailPath(postId, { replace = false } = {}) {
  const nextPath = postId ? getPostPath(postId) : "/";
  if (window.location.pathname === nextPath) {
    return;
  }

  const method = replace ? "replaceState" : "pushState";
  window.history[method]({ postId }, "", nextPath);
}

function copyText(text) {
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "true");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  textarea.style.pointerEvents = "none";
  document.body.append(textarea);
  textarea.select();
  textarea.setSelectionRange(0, textarea.value.length);

  let copied = false;

  try {
    copied = document.execCommand("copy");
  } catch (_error) {
    copied = false;
  }

  textarea.remove();
  return copied;
}

async function sharePost(post) {
  if (!post) {
    return;
  }

  const shareUrl = getPostUrl(post.id);
  const shareData = {
    title: post.title,
    text: `${post.title} - AI time 社区`,
    url: shareUrl,
  };

  try {
    if (navigator.share) {
      await navigator.share(shareData);
      return;
    }

    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(shareUrl);
      window.alert("分享链接已复制。");
      return;
    }
  } catch (error) {
    if (error?.name === "AbortError") {
      return;
    }
  }

  if (copyText(shareUrl)) {
    window.alert("分享链接已复制。");
    return;
  }

  window.prompt("复制这条分享链接", shareUrl);
}

async function shareActivePost() {
  await sharePost(state.activePost);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function renderInlineRichText(value) {
  const urlPattern = /(https?:\/\/[^\s<]+)/g;

  return String(value)
    .split(urlPattern)
    .map((part, index) => {
      if (index % 2 === 1) {
        const safeUrl = escapeHtml(part);
        return `<a href="${safeUrl}" target="_blank" rel="noreferrer">${safeUrl}</a>`;
      }

      return escapeHtml(part);
    })
    .join("");
}

function renderRichText(value, className) {
  const source = String(value || "")
    .replaceAll("\r\n", "\n")
    .trim();

  if (!source) {
    return "";
  }

  const blocks = source
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);

  const markup = blocks
    .map((block) => {
      const lines = block
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);

      if (!lines.length) {
        return "";
      }

      if (lines.length === 1 && /^[^\n]+[:：]$/.test(lines[0])) {
        return `<h3 class="rich-text__heading">${renderInlineRichText(lines[0].replace(/[:：]$/, ""))}</h3>`;
      }

      if (lines.every((line) => /^[-*•]\s+/.test(line))) {
        return `
          <ul class="rich-text__list">
            ${lines
              .map((line) => `<li>${renderInlineRichText(line.replace(/^[-*•]\s+/, ""))}</li>`)
              .join("")}
          </ul>
        `;
      }

      return `<p>${lines.map((line) => renderInlineRichText(line)).join("<br />")}</p>`;
    })
    .join("");

  return `<div class="${className} rich-text">${markup}</div>`;
}

function formatTime(isoString) {
  const date = new Date(isoString);
  const diff = Date.now() - date.getTime();
  const minutes = Math.max(1, Math.floor(diff / 60000));

  if (minutes < 60) return `${minutes} 分钟前`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} 小时前`;

  return `${Math.floor(hours / 24)} 天前`;
}

function formatMemberCount(count) {
  if (count >= 1000) {
    return `${(count / 1000).toFixed(1)}k`;
  }

  return String(count);
}

function formatMobileAuthLabel(user) {
  if (!user) {
    return "匿名";
  }

  return "已登录";
}

async function api(path, options = {}) {
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };

  const response = await fetch(path, {
    ...options,
    headers,
  });

  if (!response.ok) {
    let message = "请求失败，请稍后再试。";

    try {
      const error = await response.json();
      if (error.message) {
        message = error.message;
      }
    } catch (_error) {
      // ignore parse failures
    }

    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  return response.json();
}

async function uploadImage(file) {
  const formData = new FormData();
  formData.append("image", file);

  const response = await fetch("/api/uploads", {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    let message = "上传失败，请稍后再试。";
    try {
      const error = await response.json();
      if (error.message) {
        message = error.message;
      }
    } catch (_error) {
      // ignore parse failures
    }

    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  return response.json();
}

function renderAttachmentList(attachments = [], removable = false) {
  if (!attachments.length) {
    return '<div class="upload-list__empty">还没有图片</div>';
  }

  return attachments
    .map(
      (attachment) => `
        <article class="upload-card">
          <img src="${escapeHtml(attachment.url)}" alt="${escapeHtml(attachment.name)}" />
          <div class="upload-card__meta">
            <strong>${escapeHtml(attachment.name)}</strong>
            <span>${Math.max(1, Math.round(attachment.size / 1024))} KB</span>
          </div>
          ${
            removable
              ? `<button class="button button--ghost button--compact" type="button" data-remove-upload-id="${attachment.id}">移除</button>`
              : ""
          }
        </article>
      `,
    )
    .join("");
}

function renderContentAttachments(attachments = [], variant = "default") {
  if (!attachments.length) {
    return "";
  }

  const galleryClass = `attachment-gallery ${variant === "detail" ? "attachment-gallery--detail" : ""}`;
  const itemClass = `attachment-gallery__item ${attachments.length === 1 ? "attachment-gallery__item--single" : ""}`;

  return `
    <div class="${galleryClass}">
      ${attachments
        .map(
          (attachment) => `
            <a class="${itemClass}" href="${escapeHtml(attachment.url)}" target="_blank" rel="noreferrer">
              <img src="${escapeHtml(attachment.url)}" alt="${escapeHtml(attachment.name)}" />
            </a>
          `,
        )
        .join("")}
    </div>
  `;
}

function safeShowModal(dialog) {
  if (!dialog.open) {
    dialog.showModal();
  }
}

function safeShow(dialog) {
  if (!dialog.open) {
    dialog.show();
  }
}

function closeAuthDialogs() {
  if (loginDialog.open) loginDialog.close();
  if (registerDialog.open) registerDialog.close();
}

function setMobileAccountMenu(open) {
  state.mobileAccountMenuOpen = open;
  mobileAccountMenu.hidden = !open;
  mobileAccountToggle.setAttribute("aria-expanded", open ? "true" : "false");
}

function closeMobileAccountMenu() {
  setMobileAccountMenu(false);
}

function setMobileSearchOpen(open) {
  state.mobileSearchOpen = open;
  searchInput.parentElement.classList.toggle("is-open", open);
  mobileSearchToggle.setAttribute("aria-expanded", open ? "true" : "false");
}

function closeMobileSearch() {
  setMobileSearchOpen(false);
}

function setMobileCategoryMenu(open) {
  state.mobileCategoryMenuOpen = open;
  mobileCategoryMenu.hidden = !open;
  toggleMobileSidebar.setAttribute("aria-expanded", open ? "true" : "false");
}

function closeMobileCategoryMenu() {
  setMobileCategoryMenu(false);
}

function openAuthDialog(mode = "login") {
  closeAuthDialogs();
  closeMobileAccountMenu();
  closeMobileSearch();
  closeMobileCategoryMenu();
  const dialog = mode === "register" ? registerDialog : loginDialog;
  const input = mode === "register" ? registerEmail : loginEmail;
  safeShow(dialog);
  requestAnimationFrame(() => {
    input?.focus({ preventScroll: true });
  });
}

function resetUserDashboard() {
  state.userDashboard = {
    posts: [],
    comments: [],
    notifications: [],
    counts: {
      posts: 0,
      comments: 0,
      notifications: 0,
    },
  };
}

function renderAuthState() {
  if (state.currentUser) {
    authStatus.textContent = `${state.currentUser.name} · 已登录`;
    mobileAuthStatus.textContent = formatMobileAuthLabel(state.currentUser);
    mobileAuthStatus.setAttribute("title", `${state.currentUser.name} · ${state.currentUser.email}`);
    openLogin.hidden = true;
    openRegister.hidden = true;
    mobileOpenLogin.hidden = true;
    mobileOpenRegister.hidden = true;
    openUserCenter.hidden = false;
    mobileOpenUserCenter.hidden = false;
    logoutAction.hidden = false;
    mobileLogoutAction.hidden = false;
    openComposer.textContent = "+";
    openComposer.setAttribute("aria-label", "发布帖子");
    openComposer.setAttribute("title", "发布帖子");
    mobileOpenComposer.hidden = false;
    composerIdentity.textContent = `将以 ${state.currentUser.name}（${state.currentUser.email}）的身份发布`;
    userCenterCount.hidden = state.userDashboard.counts.notifications < 1;
    userCenterCount.textContent = String(state.userDashboard.counts.notifications);
    mobileUserCenterCount.hidden = state.userDashboard.counts.notifications < 1;
    mobileUserCenterCount.textContent = String(state.userDashboard.counts.notifications);
    mobileAccountCount.hidden = state.userDashboard.counts.notifications < 1;
    mobileAccountCount.textContent = String(state.userDashboard.counts.notifications);
  } else {
    authStatus.textContent = "匿名浏览中";
    mobileAuthStatus.textContent = formatMobileAuthLabel(null);
    mobileAuthStatus.removeAttribute("title");
    openLogin.hidden = false;
    openRegister.hidden = false;
    mobileOpenLogin.hidden = false;
    mobileOpenRegister.hidden = false;
    openUserCenter.hidden = true;
    mobileOpenUserCenter.hidden = true;
    logoutAction.hidden = true;
    mobileLogoutAction.hidden = true;
    openComposer.textContent = "+";
    openComposer.setAttribute("aria-label", "登录后发帖");
    openComposer.setAttribute("title", "登录后发帖");
    mobileOpenComposer.hidden = false;
    composerIdentity.textContent = "登录后会自动使用你的账号身份发布";
    userCenterCount.hidden = true;
    userCenterCount.textContent = "0";
    mobileUserCenterCount.hidden = true;
    mobileUserCenterCount.textContent = "0";
    mobileAccountCount.hidden = true;
    mobileAccountCount.textContent = "0";
  }
}

function renderComposerUploads() {
  composerUploadList.innerHTML = renderAttachmentList(state.composerUploads, true);
}

function renderCategories() {
  const categoryMarkup = state.categories
    .map(
      (category) => `
        <button class="category-pill ${state.activeCategory === category.id ? "is-active" : ""}" data-category="${escapeHtml(category.id)}">
          <span>${escapeHtml(category.name)}</span>
          <strong>${category.count}</strong>
        </button>
      `,
    )
    .join("");

  categoryList.innerHTML = categoryMarkup;
  mobileCategoryList.innerHTML = categoryMarkup;
  mobileCategoryLabel.textContent = state.categories.find((category) => category.id === state.activeCategory)?.name || "全部";

  categoryField.innerHTML = state.categories
    .filter((category) => category.id !== "all")
    .map((category) => `<option value="${escapeHtml(category.id)}">${escapeHtml(category.name)}</option>`)
    .join("");
}

function renderPosts() {
  if (!state.posts.length) {
    postList.innerHTML =
      '<div class="empty">没有找到匹配的帖子，可以换个关键词，或者切换到其他分区看看。</div>';
    detailPanel.innerHTML = '<div class="empty">选择一篇帖子查看详情。</div>';
    return;
  }

  postList.innerHTML = state.posts
    .map(
      (post) => `
        <article class="post-card ${post.id === state.activePostId ? "is-active" : ""}" data-post-id="${post.id}">
          <div class="post-card__top">
            <span class="post-card__tag">${escapeHtml(post.categoryName)}</span>
            <span class="meta">${formatTime(post.createdAt)}</span>
          </div>
          <h3>${escapeHtml(post.title)}</h3>
          <p>${escapeHtml(post.excerpt)}</p>
          <div class="post-card__footer">
            <span>${escapeHtml(post.author)}</span>
            <div class="post-card__meta-actions">
              <span>${post.likes} 赞 · ${post.replies} 回复</span>
              <button class="button button--ghost button--compact" type="button" data-share-post-id="${post.id}">
                分享
              </button>
              <button class="reaction-button reaction-button--small" type="button" data-like-post-id="${post.id}">
                <span>点赞</span>
                <strong>${post.likes}</strong>
              </button>
            </div>
          </div>
        </article>
      `,
    )
    .join("");
}

function renderReadonlyBox() {
  return `
    <div class="readonly-box">
      <strong>匿名用户只能浏览内容</strong>
      <span>注册或登录后才能发表评论和发起讨论。</span>
      <div class="detail__actions detail__actions--split">
        <button class="button button--ghost" type="button" data-open-auth="login">先登录</button>
        <button class="button button--primary" type="button" data-open-auth="register">立即注册</button>
      </div>
    </div>
  `;
}

function renderPostActions(post) {
  return `
    <div class="reaction-bar">
      <button class="reaction-button" type="button" data-like-post-id="${post.id}">
        <span>点赞</span>
        <strong>${post.likes}</strong>
      </button>
      <span class="reaction-bar__meta">${post.replies} 条回复</span>
      <button class="button button--ghost button--compact" type="button" data-share-post-id="${post.id}">
        分享
      </button>
    </div>
  `;
}

function renderComment(comment, depth = 0) {
  return `
    <div class="comment ${depth ? "comment--nested" : ""}">
      <div class="comment__head">
        <strong>${escapeHtml(comment.author)}</strong>
        <span>${formatTime(comment.createdAt)}</span>
      </div>
      ${
        comment.replyToAuthor
          ? `<p class="comment__reply-to">回复 ${escapeHtml(comment.replyToAuthor)}</p>`
          : ""
      }
      ${renderRichText(comment.body, "comment__body")}
      ${renderContentAttachments(comment.attachments)}
      <div class="comment__actions">
        <button class="reaction-button reaction-button--small" type="button" data-like-comment-id="${comment.id}">
          <span>点赞</span>
          <strong>${comment.likes}</strong>
        </button>
        <button class="button button--ghost button--compact" type="button" data-reply-comment-id="${comment.id}" data-reply-author="${escapeHtml(comment.author)}">
          回复
        </button>
      </div>
      ${
        comment.replies.length
          ? `<div class="comment__children">${comment.replies.map((reply) => renderComment(reply, depth + 1)).join("")}</div>`
          : ""
      }
    </div>
  `;
}

function renderDetail() {
  if (!state.activePost) {
    detailPanel.innerHTML = '<div class="empty">选择一篇帖子查看详情。</div>';
    return;
  }

  detailPanel.innerHTML = `
    <div class="detail__meta">
      <span class="detail__tag">${escapeHtml(state.activePost.categoryName)}</span>
      <span class="meta">${formatTime(state.activePost.createdAt)}</span>
    </div>
    <h2>${escapeHtml(state.activePost.title)}</h2>
    <div class="post-card__footer">
      <span>作者 ${escapeHtml(state.activePost.author)}</span>
      <span>${state.activePost.likes} 赞 · ${state.activePost.replies} 回复</span>
    </div>
    ${renderPostActions(state.activePost)}
    ${renderContentAttachments(state.activePost.attachments, "detail")}
    ${renderRichText(state.activePost.content, "detail__body")}
    <p class="eyebrow">最新回复</p>
    <div class="detail__comments">
      ${
        state.activePost.comments.length
          ? state.activePost.comments.map((comment) => renderComment(comment)).join("")
          : '<div class="empty empty--inline">还没有回复。</div>'
      }
    </div>
    ${
      state.currentUser
        ? `
          <form id="commentForm" class="detail__form">
            <p class="hint">将以 ${escapeHtml(state.currentUser.name)} 的身份回复</p>
            ${
              state.commentReply
                ? `
                  <div class="reply-banner">
                    <span>正在回复 ${escapeHtml(state.commentReply.author)}</span>
                    <button class="text-link" type="button" data-clear-reply="true">取消</button>
                  </div>
                `
                : ""
            }
            <label>
              回复内容
              <textarea id="commentBody" rows="4" placeholder="分享你的看法、经验或者解决方案" maxlength="3000">${escapeHtml(state.commentDraft)}</textarea>
            </label>
            <div class="upload-box upload-box--compact">
              <div class="upload-box__head">
                <strong>评论图片</strong>
                <span>支持粘贴截图或上传图片，单张最大 15MB</span>
              </div>
              <label class="upload-box__picker">
                <input id="commentImageInput" type="file" accept="image/*" multiple />
                <span>选择图片</span>
              </label>
              <div class="upload-list">${renderAttachmentList(state.commentUploads, true)}</div>
            </div>
            <div class="detail__actions">
              <button class="button button--primary" type="submit">${state.commentReply ? "回复评论" : "发布回复"}</button>
            </div>
          </form>
        `
        : renderReadonlyBox()
    }
  `;
}

function renderStats(stats) {
  membersStat.textContent = formatMemberCount(stats.members);
  postsTodayStat.textContent = String(stats.postsToday);
  replyRateStat.textContent = `${stats.replyRate}%`;
}

async function loadCurrentUser() {
  const result = await api("/api/auth/me");
  state.currentUser = result.user;
  renderAuthState();
}

async function loadUserDashboard() {
  if (!state.currentUser) {
    resetUserDashboard();
    renderAuthState();
    renderUserCenter();
    return;
  }

  state.userDashboard = await api("/api/me/dashboard");
  renderAuthState();
  renderUserCenter();
}

async function loadCategories() {
  state.categories = await api("/api/categories");
  renderCategories();
}

async function loadStats() {
  const stats = await api("/api/stats");
  renderStats(stats);
}

async function loadPosts() {
  const requestId = ++postsRequestId;
  postList.innerHTML = '<div class="empty">正在加载帖子...</div>';

  const params = new URLSearchParams({
    category: state.activeCategory,
    sort: state.activeSort,
    q: state.keyword,
  });

  const posts = await api(`/api/posts?${params.toString()}`);
  if (requestId !== postsRequestId) {
    return;
  }

  state.posts = posts;

  if (!state.posts.some((post) => post.id === state.activePostId)) {
    state.activePostId = state.posts[0]?.id ?? null;
    state.activePost = null;
  }

  renderPosts();
}

async function loadPostDetail(postId) {
  const requestId = ++postDetailRequestId;
  detailPanel.innerHTML = '<div class="empty">正在加载详情...</div>';
  if (state.activePostId !== postId) {
    state.commentReply = null;
    state.commentUploads = [];
    state.commentDraft = "";
  }
  const post = await api(`/api/posts/${postId}`);
  if (requestId !== postDetailRequestId) {
    return;
  }

  state.activePost = post;
  state.activePostId = state.activePost.id;
  renderPosts();
  renderDetail();
}

async function openDetail(postId, options = {}) {
  const { replaceHistory = false } = options;
  safeShowModal(detailDialog);
  await loadPostDetail(postId);
  syncDetailPath(postId, { replace: replaceHistory });
}

function closeDetailDialog({ syncHistory = true } = {}) {
  if (detailDialog.open) {
    detailDialog.close();
    return;
  }

  if (syncHistory) {
    syncDetailPath(null);
  }
}

async function syncDetailFromLocation({ replaceHistory = false } = {}) {
  const routePostId = parsePostIdFromPath();

  if (!routePostId) {
    if (detailDialog.open) {
      detailDialog.close();
    }
    return;
  }

  try {
    await openDetail(routePostId, { replaceHistory });
  } catch (error) {
    if (detailDialog.open) {
      detailDialog.close();
    }
    syncDetailPath(null, { replace: true });
    window.alert(error.message);
  }
}

function syncSortTabs() {
  document.querySelectorAll(".tab").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.sort === state.activeSort);
  });
}

async function refreshAll() {
  await Promise.all([loadCurrentUser(), loadCategories(), loadStats()]);
  await loadUserDashboard();
  await loadPosts();
  if (detailDialog.open && state.activePostId) {
    await loadPostDetail(state.activePostId);
  }
}

function focusCommentComposer() {
  requestAnimationFrame(() => {
    const textarea = document.querySelector("#commentBody");
    if (!textarea) return;
    textarea.focus();
    textarea.setSelectionRange(textarea.value.length, textarea.value.length);
  });
}

async function syncPostState(post) {
  state.activePost = post;
  state.activePostId = post.id;
  await Promise.all([loadCategories(), loadStats(), loadPosts(), loadUserDashboard()]);
  renderDetail();
}

function setUploads(kind, uploads) {
  if (kind === "composer") {
    state.composerUploads = uploads;
    renderComposerUploads();
    return;
  }

  state.commentUploads = uploads;
  renderDetail();
}

async function removeUpload(kind, uploadId) {
  try {
    await api(`/api/uploads/${uploadId}`, { method: "DELETE" });
    const next = (kind === "composer" ? state.composerUploads : state.commentUploads).filter(
      (attachment) => attachment.id !== uploadId,
    );
    setUploads(kind, next);
  } catch (error) {
    window.alert(error.message);
  }
}

async function handleFilesUpload(kind, fileList) {
  const files = [...fileList].filter((file) => file.type.startsWith("image/"));
  if (!files.length) {
    return;
  }

  if (!ensureAuthenticated("login")) {
    return;
  }

  try {
    const uploads = [];
    for (const file of files) {
      const result = await uploadImage(file);
      uploads.push(result.attachment);
    }

    const current = kind === "composer" ? state.composerUploads : state.commentUploads;
    setUploads(kind, [...current, ...uploads]);
  } catch (error) {
    if (error.status === 401) {
      openAuthDialog("login");
    } else {
      window.alert(error.message);
    }
  }
}

async function handlePasteUpload(kind, event) {
  const files = [...(event.clipboardData?.items || [])]
    .filter((item) => item.kind === "file")
    .map((item) => item.getAsFile())
    .filter(Boolean);

  if (!files.length) {
    return;
  }

  event.preventDefault();
  await handleFilesUpload(kind, files);
}

async function cleanupPendingUploads(uploads) {
  for (const attachment of uploads) {
    try {
      await api(`/api/uploads/${attachment.id}`, { method: "DELETE" });
    } catch (_error) {
      // ignore cleanup failures
    }
  }
}

async function resetComposerDraft({ cleanup = false } = {}) {
  if (cleanup && state.composerUploads.length) {
    await cleanupPendingUploads(state.composerUploads);
  }

  state.composerUploads = [];
  titleField.value = "";
  contentField.value = "";
  composerImageInput.value = "";
  renderComposerUploads();
}

function ensureAuthenticated(mode = "login") {
  if (state.currentUser) return true;
  openAuthDialog(mode);
  return false;
}

function renderDashboardTabButton(tab, label, count) {
  return `
    <button
      class="user-center-tab ${state.userCenterTab === tab ? "is-active" : ""}"
      type="button"
      data-user-tab="${tab}"
    >
      <span>${label}</span>
      <strong>${count}</strong>
    </button>
  `;
}

function renderUserPostItem(post) {
  return `
    <article class="user-card">
      <div class="user-card__top">
        <span class="post-card__tag">${escapeHtml(post.categoryName)}</span>
        <span class="meta">${formatTime(post.createdAt)}</span>
      </div>
      <h3>${escapeHtml(post.title)}</h3>
      <p>${escapeHtml(post.excerpt)}</p>
      <div class="user-card__footer">
        <span>${post.likes} 赞 · ${post.replies} 回复</span>
        <button class="button button--ghost button--compact" type="button" data-dashboard-post-id="${post.id}">
          查看帖子
        </button>
      </div>
    </article>
  `;
}

function renderUserCommentItem(comment) {
  return `
    <article class="user-card user-card--compact">
      <div class="user-card__top">
        <span class="post-card__tag">${escapeHtml(comment.postCategoryName)}</span>
        <span class="meta">${formatTime(comment.createdAt)}</span>
      </div>
      <h3>${escapeHtml(comment.postTitle)}</h3>
      ${
        comment.replyToAuthor
          ? `<p class="user-card__meta-line">回复 ${escapeHtml(comment.replyToAuthor)}</p>`
          : '<p class="user-card__meta-line">你发布了一条评论</p>'
      }
      <p>${escapeHtml(comment.body || "这条评论包含图片附件。")}</p>
      <div class="user-card__footer">
        <span>${comment.likes} 赞${comment.attachments.length ? ` · ${comment.attachments.length} 张图` : ""}</span>
        <button class="button button--ghost button--compact" type="button" data-dashboard-post-id="${comment.postId}">
          查看原帖
        </button>
      </div>
    </article>
  `;
}

function renderNotificationItem(notification) {
  const title =
    notification.type === "comment_reply" ? "有人回复了你的评论" : "有人评论了你的帖子";
  const detail =
    notification.type === "comment_reply"
      ? `@${notification.actor} 回复了你`
      : `@${notification.actor} 在你的帖子下留言`;

  return `
    <article class="user-card user-card--compact">
      <div class="user-card__top">
        <span class="post-card__tag">${escapeHtml(notification.postCategoryName)}</span>
        <span class="meta">${formatTime(notification.createdAt)}</span>
      </div>
      <h3>${title}</h3>
      <p class="user-card__meta-line">${escapeHtml(notification.postTitle)}</p>
      <p>${escapeHtml(detail)}${notification.body ? `：${escapeHtml(notification.body)}` : ""}</p>
      <div class="user-card__footer">
        <span>${notification.attachments.length ? `${notification.attachments.length} 张图附件` : "查看上下文"}</span>
        <button class="button button--ghost button--compact" type="button" data-dashboard-post-id="${notification.postId}">
          打开帖子
        </button>
      </div>
    </article>
  `;
}

function renderUserCenter() {
  userCenterTabs.innerHTML = [
    renderDashboardTabButton("notifications", "回复提醒", state.userDashboard.counts.notifications),
    renderDashboardTabButton("posts", "我的帖子", state.userDashboard.counts.posts),
    renderDashboardTabButton("comments", "我的评论", state.userDashboard.counts.comments),
  ].join("");

  if (!state.currentUser) {
    userCenterPanel.innerHTML = '<div class="empty">登录后可以查看自己的帖子、评论和回复提醒。</div>';
    return;
  }

  const activeItems =
    state.userCenterTab === "posts"
      ? state.userDashboard.posts
      : state.userCenterTab === "comments"
        ? state.userDashboard.comments
        : state.userDashboard.notifications;

  if (!activeItems.length) {
    const emptyText =
      state.userCenterTab === "posts"
        ? "你还没有发布过帖子。"
        : state.userCenterTab === "comments"
          ? "你还没有留下评论。"
          : "暂时还没有新的回复提醒。";

    userCenterPanel.innerHTML = `<div class="empty">${emptyText}</div>`;
    return;
  }

  userCenterPanel.innerHTML = `
    <div class="user-center-list">
      ${activeItems
        .map((item) =>
          state.userCenterTab === "posts"
            ? renderUserPostItem(item)
            : state.userCenterTab === "comments"
              ? renderUserCommentItem(item)
              : renderNotificationItem(item),
        )
        .join("")}
    </div>
  `;
}

async function handlePostSubmit() {
  if (!ensureAuthenticated("login")) return;

  const payload = {
    title: titleField.value.trim(),
    category: categoryField.value,
    content: contentField.value.trim(),
    attachmentIds: state.composerUploads.map((attachment) => attachment.id),
  };

  if (!payload.title || !payload.category || (!payload.content && !payload.attachmentIds.length)) {
    window.alert("请先填写标题、分区，并至少输入正文或上传一张图片。");
    return;
  }

  submitPost.disabled = true;
  submitPost.textContent = "发布中...";

  try {
    const post = await api("/api/posts", {
      method: "POST",
      body: JSON.stringify(payload),
    });

    await resetComposerDraft();
    state.activeCategory = "all";
    state.activeSort = "latest";
    state.keyword = "";
    state.activePostId = post.id;
    searchInput.value = "";
    syncSortTabs();
    composer.close();
    await refreshAll();
    await openDetail(post.id);
  } catch (error) {
    if (error.status === 401) {
      openAuthDialog("login");
    } else {
      window.alert(error.message);
    }
  } finally {
    submitPost.disabled = false;
    submitPost.textContent = "发布";
  }
}

async function handleCommentSubmit(event) {
  event.preventDefault();

  if (!ensureAuthenticated("login") || !state.activePostId) {
    return;
  }

  const bodyInput = document.querySelector("#commentBody");
  const submitButton = event.target.querySelector("button[type='submit']");
  const payload = {
    body: bodyInput.value.trim(),
    parentCommentId: state.commentReply?.id || null,
    attachmentIds: state.commentUploads.map((attachment) => attachment.id),
  };

  if (!payload.body && !payload.attachmentIds.length) {
    window.alert("评论内容或图片至少需要一项。");
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = "发布中...";

  try {
    state.activePost = await api(`/api/posts/${state.activePostId}/comments`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    bodyInput.value = "";
    state.commentReply = null;
    state.commentUploads = [];
    state.commentDraft = "";
    await syncPostState(state.activePost);
  } catch (error) {
    if (error.status === 401) {
      openAuthDialog("login");
    } else {
      window.alert(error.message);
    }
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "发布回复";
  }
}

async function handlePostLike() {
  if (!ensureAuthenticated("login") || !state.activePostId) {
    return;
  }

  try {
    const post = await api(`/api/posts/${state.activePostId}/like`, {
      method: "POST",
    });
    await syncPostState(post);
  } catch (error) {
    if (error.status === 401) {
      openAuthDialog("login");
    } else {
      window.alert(error.message);
    }
  }
}

async function handleCommentLike(commentId) {
  if (!ensureAuthenticated("login")) {
    return;
  }

  try {
    const post = await api(`/api/comments/${commentId}/like`, {
      method: "POST",
    });
    await syncPostState(post);
  } catch (error) {
    if (error.status === 401) {
      openAuthDialog("login");
    } else {
      window.alert(error.message);
    }
  }
}

async function handleLoginSubmit(event) {
  event.preventDefault();
  const submitButton = event.target.querySelector("button[type='submit']");

  submitButton.disabled = true;
  submitButton.textContent = "登录中...";

  try {
    await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email: loginEmail.value.trim(),
        password: loginPassword.value,
      }),
    });

    loginPassword.value = "";
    loginDialog.close();
    await refreshAll();
  } catch (error) {
    window.alert(error.message);
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "登录";
  }
}

async function handleRegisterSubmit(event) {
  event.preventDefault();
  const submitButton = event.target.querySelector("button[type='submit']");

  submitButton.disabled = true;
  submitButton.textContent = "注册中...";

  try {
    await api("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        name: registerName.value.trim(),
        email: registerEmail.value.trim(),
        password: registerPassword.value,
      }),
    });

    registerName.value = "";
    registerEmail.value = "";
    registerPassword.value = "";
    registerDialog.close();
    await refreshAll();
  } catch (error) {
    window.alert(error.message);
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "注册账号";
  }
}

async function handleLogout() {
  await api("/api/auth/logout", { method: "POST" });
  state.currentUser = null;
  state.commentReply = null;
  state.composerUploads = [];
  state.commentUploads = [];
  state.commentDraft = "";
  resetUserDashboard();
  closeMobileAccountMenu();
  if (userCenterDialog.open) {
    userCenterDialog.close();
  }
  renderAuthState();
  renderComposerUploads();
  renderDetail();
  renderUserCenter();
}

function bindEvents() {
  categoryList.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-category]");
    if (!button) return;
    state.activeCategory = button.dataset.category;
    renderCategories();
    await loadPosts();
  });

  mobileCategoryList.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-category]");
    if (!button) return;
    state.activeCategory = button.dataset.category;
    closeMobileCategoryMenu();
    renderCategories();
    await loadPosts();
  });

  sortTabs.addEventListener("click", async (event) => {
    const tab = event.target.closest("[data-sort]");
    if (!tab) return;
    state.activeSort = tab.dataset.sort;
    syncSortTabs();
    await loadPosts();
  });

  postList.addEventListener("click", async (event) => {
    const likeButton = event.target.closest("[data-like-post-id]");
    if (likeButton) {
      event.stopPropagation();
      state.activePostId = Number(likeButton.dataset.likePostId);
      await handlePostLike();
      return;
    }

    const shareButton = event.target.closest("[data-share-post-id]");
    if (shareButton) {
      event.stopPropagation();
      const postId = Number(shareButton.dataset.sharePostId);
      const post = state.posts.find((item) => item.id === postId);
      await sharePost(post);
      return;
    }

    const card = event.target.closest("[data-post-id]");
    if (!card) return;
    await openDetail(Number(card.dataset.postId));
  });

  searchInput.addEventListener("input", async (event) => {
    state.keyword = event.target.value;
    window.clearTimeout(searchDebounceTimer);
    searchDebounceTimer = window.setTimeout(() => {
      loadPosts().catch((error) => {
        postList.innerHTML = `<div class="empty">加载失败：${escapeHtml(error.message)}</div>`;
      });
    }, SEARCH_DEBOUNCE_MS);
  });

  openComposer.addEventListener("click", () => {
    if (!ensureAuthenticated("login")) return;
    composer.showModal();
  });

  mobileOpenComposer.addEventListener("click", () => {
    closeMobileAccountMenu();
    closeMobileSearch();
    if (!ensureAuthenticated("login")) return;
    composer.showModal();
  });

  openUserCenter.addEventListener("click", async () => {
    if (!ensureAuthenticated("login")) return;
    await loadUserDashboard();
    closeMobileAccountMenu();
    safeShowModal(userCenterDialog);
  });

  mobileOpenUserCenter.addEventListener("click", async () => {
    if (!ensureAuthenticated("login")) return;
    await loadUserDashboard();
    closeMobileAccountMenu();
    safeShowModal(userCenterDialog);
  });

  contentField.addEventListener("paste", async (event) => {
    await handlePasteUpload("composer", event);
  });

  composerImageInput.addEventListener("change", async (event) => {
    await handleFilesUpload("composer", event.target.files || []);
    composerImageInput.value = "";
  });

  composerUploadList.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-remove-upload-id]");
    if (!button) return;
    await removeUpload("composer", Number(button.dataset.removeUploadId));
  });

  composer.addEventListener("close", async () => {
    if (composer.returnValue === "cancel") {
      await resetComposerDraft({ cleanup: true });
    }
  });

  openLogin.addEventListener("click", () => openAuthDialog("login"));
  openRegister.addEventListener("click", () => openAuthDialog("register"));
  mobileOpenLogin.addEventListener("click", () => openAuthDialog("login"));
  mobileOpenRegister.addEventListener("click", () => openAuthDialog("register"));
  mobileAccountToggle.addEventListener("click", (event) => {
    event.stopPropagation();
    closeMobileSearch();
    closeMobileCategoryMenu();
    setMobileAccountMenu(!state.mobileAccountMenuOpen);
  });
  mobileSearchToggle.addEventListener("click", (event) => {
    event.stopPropagation();
    closeMobileAccountMenu();
    closeMobileCategoryMenu();
    const nextOpen = !state.mobileSearchOpen;
    setMobileSearchOpen(nextOpen);
    if (nextOpen) {
      requestAnimationFrame(() => searchInput.focus({ preventScroll: true }));
    }
  });
  authStatus.addEventListener("click", () => {
    if (state.currentUser) return;
    closeAuthDialogs();
  });
  mobileAuthStatus.addEventListener("click", () => {
    if (state.currentUser) return;
    closeMobileAccountMenu();
  });
  closeLogin.addEventListener("click", () => loginDialog.close());
  closeRegister.addEventListener("click", () => registerDialog.close());
  closeUserCenter.addEventListener("click", () => userCenterDialog.close());
  closeDetail.addEventListener("click", () => closeDetailDialog());
  logoutAction.addEventListener("click", handleLogout);
  mobileLogoutAction.addEventListener("click", handleLogout);
  submitPost.addEventListener("click", handlePostSubmit);
  loginForm.addEventListener("submit", handleLoginSubmit);
  registerForm.addEventListener("submit", handleRegisterSubmit);

  detailPanel.addEventListener("submit", async (event) => {
    if (event.target.id === "commentForm") {
      await handleCommentSubmit(event);
    }
  });

  detailPanel.addEventListener("input", (event) => {
    if (event.target.id === "commentBody") {
      state.commentDraft = event.target.value;
    }
  });

  detailPanel.addEventListener("paste", async (event) => {
    if (event.target.id !== "commentBody") return;
    await handlePasteUpload("comment", event);
  });

  detailPanel.addEventListener("change", async (event) => {
    if (event.target.id !== "commentImageInput") return;
    await handleFilesUpload("comment", event.target.files || []);
    event.target.value = "";
  });

  detailPanel.addEventListener("click", (event) => {
    const clearReplyButton = event.target.closest("[data-clear-reply]");
    if (clearReplyButton) {
      state.commentReply = null;
      renderDetail();
      focusCommentComposer();
      return;
    }

    const replyButton = event.target.closest("[data-reply-comment-id]");
    if (replyButton) {
      if (!ensureAuthenticated("login")) return;
      state.commentReply = {
        id: Number(replyButton.dataset.replyCommentId),
        author: replyButton.dataset.replyAuthor || "该用户",
      };
      renderDetail();
      focusCommentComposer();
      return;
    }

    const postLikeButton = event.target.closest("[data-like-post-id]");
    if (postLikeButton) {
      handlePostLike();
      return;
    }

    const shareButton = event.target.closest("[data-share-post-id]");
    if (shareButton) {
      shareActivePost();
      return;
    }

    const commentLikeButton = event.target.closest("[data-like-comment-id]");
    if (commentLikeButton) {
      handleCommentLike(Number(commentLikeButton.dataset.likeCommentId));
      return;
    }

    const removeUploadButton = event.target.closest("[data-remove-upload-id]");
    if (removeUploadButton) {
      removeUpload("comment", Number(removeUploadButton.dataset.removeUploadId));
      return;
    }

    const switchButton = event.target.closest("[data-switch-auth]");
    if (switchButton) {
      openAuthDialog(switchButton.dataset.switchAuth || "login");
      return;
    }

    const button = event.target.closest("[data-open-auth]");
    if (!button) return;
    openAuthDialog(button.dataset.openAuth || "login");
  });

  loginDialog.addEventListener("click", (event) => {
    const closeButton = event.target.closest("[data-close-auth]");
    if (closeButton) {
      loginDialog.close();
      return;
    }
    const button = event.target.closest("[data-switch-auth]");
    if (!button) return;
    openAuthDialog(button.dataset.switchAuth || "register");
  });

  registerDialog.addEventListener("click", (event) => {
    const closeButton = event.target.closest("[data-close-auth]");
    if (closeButton) {
      registerDialog.close();
      return;
    }
    const button = event.target.closest("[data-switch-auth]");
    if (!button) return;
    openAuthDialog(button.dataset.switchAuth || "login");
  });

  userCenterDialog.addEventListener("click", async (event) => {
    const tab = event.target.closest("[data-user-tab]");
    if (tab) {
      state.userCenterTab = tab.dataset.userTab || "notifications";
      renderUserCenter();
      return;
    }

    const postButton = event.target.closest("[data-dashboard-post-id]");
    if (!postButton) return;
    userCenterDialog.close();
    await openDetail(Number(postButton.dataset.dashboardPostId));
  });

  mobileAccountMenu.addEventListener("click", (event) => {
    event.stopPropagation();
  });

  toggleMobileSidebar.addEventListener("click", (event) => {
    event.stopPropagation();
    if (window.innerWidth <= 920) {
      setMobileCategoryMenu(!state.mobileCategoryMenuOpen);
      return;
    }
    sidebar.classList.toggle("is-open");
  });

  window.addEventListener("resize", () => {
    if (window.innerWidth > 1180) {
      sidebar.classList.remove("is-open");
    }
    if (window.innerWidth > 920) {
      closeMobileCategoryMenu();
    }
    if (window.innerWidth > 640) {
      closeMobileAccountMenu();
      closeMobileSearch();
    }
  });

  window.addEventListener("scroll", () => {
    if (!state.mobileCategoryMenuOpen) return;
    closeMobileCategoryMenu();
  }, { passive: true });

  document.addEventListener("click", (event) => {
    if (mobileAccountMenu.hidden) return;
    if (mobileAccountMenu.contains(event.target) || mobileAccountToggle.contains(event.target)) return;
    closeMobileAccountMenu();
  });

  document.addEventListener("click", (event) => {
    if (!state.mobileSearchOpen) return;
    if (searchInput.parentElement.contains(event.target) || mobileSearchToggle.contains(event.target)) return;
    closeMobileSearch();
  });

  document.addEventListener("click", (event) => {
    if (mobileCategoryMenu.hidden) return;
    if (mobileCategoryMenu.contains(event.target) || toggleMobileSidebar.contains(event.target)) return;
    closeMobileCategoryMenu();
  });

  detailDialog.addEventListener("close", () => {
    state.commentReply = null;
    if (window.location.pathname !== "/") {
      syncDetailPath(null);
    }
  });

  window.addEventListener("popstate", () => {
    syncDetailFromLocation({ replaceHistory: true }).catch((error) => {
      window.alert(error.message);
    });
  });
}

document.querySelector(".topic-list").innerHTML = topicSuggestions
  .map((topic) => `<li>${escapeHtml(topic)}</li>`)
  .join("");

bindEvents();
renderComposerUploads();
renderUserCenter();
refreshAll().catch((error) => {
  postList.innerHTML = `<div class="empty">加载失败：${escapeHtml(error.message)}</div>`;
});
syncDetailFromLocation({ replaceHistory: true }).catch((error) => {
  window.alert(error.message);
});
