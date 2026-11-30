/* 简约作品集 — 前端逻辑：拉取 /api/works，分类筛选 + 点击弹窗播放视频 */

const state = { works: [], filter: "全部", subfilter: null };

const $ = (id) => document.getElementById(id);

/* ---------- 分类筛选 ---------- */
// 一级分类顺序固定；有子分类的在此配置（名称须与 works.json 的 subcategory 一字不差）
const CATEGORIES = ["全部", "AIGC", "剪辑", "TVC"];
const SUBCATS = {
  "AIGC": ["叙事旁白", "TVC实拍", "拓展", "漫剧"],
  "剪辑": ["PR", "剪映"]
};

function renderFilters() {
  const box = $("filters");
  box.innerHTML = "";
  CATEGORIES.forEach((cat) => {
    // 有子分类的一级分类：按钮在上，子分类悬浮在其正下方
    if (SUBCATS[cat]) {
      const col = document.createElement("div");
      col.className = "filter-col";

      const btn = document.createElement("button");
      btn.className = "chip" + (state.filter === cat ? " active" : "");
      btn.textContent = cat;
      btn.onclick = () => {
        state.filter = state.filter === cat ? "全部" : cat;
        state.subfilter = null;
        renderFilters();
        renderGrid();
      };
      col.appendChild(btn);

      if (state.filter === cat) {
        const subRow = document.createElement("div");
        subRow.className = "sub-row";
        SUBCATS[cat].forEach((sub) => {
          const subBtn = document.createElement("button");
          const active = state.subfilter === sub;
          subBtn.className = "chip chip-sub" + (active ? " active" : "");
          subBtn.textContent = sub;
          subBtn.onclick = () => {
            state.subfilter = active ? null : sub;
            renderFilters();
            renderGrid();
          };
          subRow.appendChild(subBtn);
        });
        col.appendChild(subRow);
      }

      box.appendChild(col);
      return;
    }

    const btn = document.createElement("button");
    btn.className = "chip" + (state.filter === cat ? " active" : "");
    btn.textContent = cat;
    btn.onclick = () => {
      state.filter = cat;
      state.subfilter = null;
      renderFilters();
      renderGrid();
    };
    box.appendChild(btn);
  });
}

function currentWorks() {
  return state.works.filter((w) => {
    if (state.filter !== "全部" && w.category !== state.filter) return false;
    if (state.subfilter && w.subcategory !== state.subfilter) return false;
    return true;
  });
}

/* ---------- 视频嵌入 ---------- */
function buildEmbed(url) {
  if (!url) return null;

  // 本地视频 / 直链视频文件
  if (/\.(mp4|webm|mov|m4v)$/i.test(url) || url.startsWith("/videos/")) {
    const v = document.createElement("video");
    v.src = url;
    v.controls = true;
    v.autoplay = true;
    v.preload = "metadata";
    // 禁用下载与画中画入口，屏蔽右键菜单
    v.setAttribute("controlsList", "nodownload noplaybackrate");
    v.disablePictureInPicture = true;
    v.oncontextmenu = () => false;
    return v;
  }

  // B 站：支持 BV 号或完整分享链接
  const bv = url.match(/(BV[0-9A-Za-z]{10})/);
  if (bv) {
    const f = document.createElement("iframe");
    f.src = `https://player.bilibili.com/player.html?bvid=${bv[1]}&autoplay=1&high_quality=1`;
    f.allow = "fullscreen";
    f.allowFullscreen = true;
    f.referrerPolicy = "no-referrer";
    return f;
  }

  // YouTube
  const yt = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/))([\w-]{11})/);
  if (yt) {
    const f = document.createElement("iframe");
    f.src = `https://www.youtube.com/embed/${yt[1]}?autoplay=1`;
    f.allow = "autoplay; fullscreen";
    f.allowFullscreen = true;
    return f;
  }

  // 其他链接，直接尝试 iframe
  const f = document.createElement("iframe");
  f.src = url;
  f.allow = "fullscreen";
  f.allowFullscreen = true;
  return f;
}

/* ---------- 弹窗播放 ---------- */
function openModal(w) {
  const media = $("modal-media");
  media.innerHTML = "";

  const player = buildEmbed(w.video_url);
  if (player) {
    // 画面右上角的全屏按钮（浏览器自带全屏键在部分环境失效）
    const fs = document.createElement("button");
    fs.className = "fs-overlay";
    fs.textContent = "⛶ 全屏";
    fs.onclick = (e) => {
      e.stopPropagation();
      if (document.fullscreenElement) {
        document.exitFullscreen();
      } else {
        media.requestFullscreen?.().catch(() => {});
      }
    };
    media.appendChild(player);
    media.appendChild(fs);
  } else {
    const tip = document.createElement("div");
    tip.className = "no-video";
    tip.textContent = "该作品暂未上传视频";
    media.appendChild(tip);
  }

  $("modal-title").textContent = w.title;
  const tags = [w.category, w.subcategory].filter(Boolean).join(" / ");
  // 弹窗里不显示工具（tool），只留分类/年份/角色
  $("modal-meta").textContent = [tags, w.year, w.role].filter(Boolean).join(" · ");
  const descEl = $("modal-desc");
  descEl.textContent = w.description || "";
  descEl.hidden = !w.description;
  $("modal").hidden = false;
  document.body.style.overflow = "hidden";
}

function closeModal() {
  $("modal").hidden = true;
  $("modal-media").innerHTML = ""; // 停止播放
  document.body.style.overflow = "";
}

/* ---------- 自动抽帧封面 ---------- */
// 没填 cover 的本地视频作品：自动从视频里抽一帧当封面
// 抽第几秒由 works.json 里的 cover_frame 控制（不填默认 0.5 秒）
function generateCoverFromVideo(card, w) {
  const isLocalVideo = /\.(mp4|webm|mov|m4v)$/i.test(w.video_url || "") || (w.video_url || "").startsWith("/videos/");
  if (w.cover || !isLocalVideo) return;

  const v = document.createElement("video");
  v.muted = true;
  v.preload = "auto";
  v.src = w.video_url;
  v.addEventListener("loadeddata", () => {
    const t = Math.min(w.cover_frame ?? 0.5, Math.max(v.duration - 0.1, 0));
    v.currentTime = t;
  });
  v.addEventListener("seeked", () => {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = v.videoWidth;
      canvas.height = v.videoHeight;
      canvas.getContext("2d").drawImage(v, 0, 0);
      const url = canvas.toDataURL("image/jpeg", 0.85);
      const coverEl = card.querySelector(".card-cover");
      coverEl.innerHTML = "";
      const img = new Image();
      img.src = url;
      img.alt = w.title;
      coverEl.appendChild(img);
    } catch (e) { /* 抽帧失败就保持文字封面 */ }
    v.removeAttribute("src"); // 释放资源
  }, { once: true });
}

/* ---------- 作品网格 ---------- */
function renderGrid() {
  const grid = $("grid");
  const works = currentWorks();
  grid.innerHTML = "";

  if (!works.length) {
    const tip = document.createElement("p");
    tip.className = "empty-tip";
    tip.textContent = "这个分类下暂时还没有作品";
    grid.appendChild(tip);
    return;
  }

  works.forEach((w) => {
    const card = document.createElement("button");
    card.className = "card";

    const cover = document.createElement("div");
    cover.className = "card-cover";
    if (w.cover) {
      const img = document.createElement("img");
      img.src = w.cover;
      img.alt = w.title;
      img.loading = "lazy";
      cover.appendChild(img);
    } else {
      const t = document.createElement("span");
      t.className = "card-cover-text";
      t.textContent = w.category;
      cover.appendChild(t);
    }

    const info = document.createElement("div");
    info.className = "card-info";
    const title = document.createElement("div");
    title.className = "card-title";
    title.textContent = w.title;
    const meta = document.createElement("div");
    meta.className = "card-meta";
    // 卡片上显示工具（tool），播放弹窗里不显示；与子分类重名时不再重复
    const tags = [w.category, w.subcategory].filter(Boolean).join(" / ");
    const tool = w.tool && w.tool !== w.subcategory ? w.tool : null;
    const parts = [tags, w.year, tool].filter(Boolean);
    meta.append(parts.join(" · "));
    info.append(title, meta);

    card.append(cover, info);
    card.onclick = () => openModal(w);
    grid.appendChild(card);
    generateCoverFromVideo(card, w);
  });
}

/* ---------- 初始化 ---------- */
async function init() {
  /* 优先走 FastAPI 接口；纯静态托管（无后端）时回退到根目录 works.json */
  let data;
  try {
    const res = await fetch("/api/works");
    if (!res.ok) throw new Error(res.status);
    data = await res.json();
  } catch {
    const res = await fetch("/works.json");
    data = await res.json();
  }
  const site = data.site || {};

  document.title = site.name ? `${site.name} · 作品集` : "作品集";
  $("site-name").textContent = site.name || "作品集";
  $("site-title").textContent = site.title || "作品集";
  $("site-intro").textContent = site.intro || "";
  $("site-about").textContent = site.intro || "";
  const contact = $("site-contact");
  contact.textContent = site.contact ? `邮箱：${site.contact}` : "";
  contact.href = site.contact && site.contact.includes("@")
    ? `mailto:${site.contact}`
    : (site.contact || "#");
  const phone = $("site-phone");
  if (site.phone) {
    phone.hidden = false;
    phone.textContent = `电话：${site.phone}`;
    phone.href = `tel:${site.phone}`;
  } else {
    phone.hidden = true;
  }
  $("footer-name").textContent = site.name || "";
  $("year").textContent = new Date().getFullYear();

  state.works = data.works || [];
  renderFilters();
  renderGrid();

  $("modal-close").onclick = closeModal;
  $("modal-backdrop").onclick = closeModal;
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !$("modal").hidden) closeModal();
  });
}

init();
