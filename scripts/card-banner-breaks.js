/* global hexo */
'use strict';

// 完整还原 Stellar v1 的 poster 卡片语义（无需修改 node_modules 或违背 v2 严格 Front Matter Schema）：
//   1. 带「短说」分类（或 POSTER_OVERRIDES 指定 topic）的文章：
//      - 卡片与文字块设为 position="top"（左上对齐），贴合 `/` 向左下斜切的五边形封面；
//      - 自动在标题上方生成 <div class="text topic">短说 <br> YYYY-MM-DD</div>。
//   2. 常规文章（无 topic）：
//      - 保持 position="bottom"（左下对齐），贴合 `\` 向右下斜切封面。
//   3. 从文章 Front Matter 的 banner.headline / banner.tagline 读取标题与描述并保留 <br> 换行，
//      同时保持 <title>、search.json、sitemap 等纯文本干净。
//   4. 通过内联 --text-banner 精确控制黑白文字（利用 adaptive-text.js 跳过内联变量的特性）。

const POSTER_OVERRIDES = {
  '用AI搓了一堆没用的小玩意儿': { color: 'black' },
  '深圳两个月': {
    color: 'white',
    caption: '2026.06.26 <br> 在宝安机场过安检的那一刻 <br> 回头看这两个月 <br> 我的感受就是看了一群傻逼'
  },
  '深圳两月记': { color: 'black' },
  '基地车还没展开先把活干了': { color: 'black' },
  '我回来了': { color: 'white' },
  '改前端他妈一天还没还完': { color: 'white' },
  'paiza社的编程游戏': { color: 'white' },
  '重新使用PS': { color: 'white' },
  '吃海带': { color: 'black' },
  '大早上的WhtCanISay': { color: 'white' }
};

const DARK_STYLE = '--text-banner:#1b1f24;--text-banner-theme:rgba(27,31,36,0.78);';
const LIGHT_STYLE = '--text-banner:#ffffff;--text-banner-theme:rgba(255,255,255,0.88);';

function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function sanitizeInlineBreaks(html) {
  // 仅保留 <br> 换行标签，其余内容全部转义
  return String(html)
    .replace(/<br\s*\/?>/gi, '\u0000BR\u0000')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/\u0000BR\u0000/g, '<br>');
}

function formatDate(d) {
  if (!d) return '';
  const dt = typeof d.format === 'function' ? d : null;
  if (dt) return dt.format('YYYY-MM-DD');
  const jsDate = new Date(d);
  if (Number.isNaN(jsDate.getTime())) return '';
  const y = jsDate.getFullYear();
  const m = String(jsDate.getMonth() + 1).padStart(2, '0');
  const day = String(jsDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function hasCategory(post, name) {
  const cats = post.categories;
  if (!cats) return false;
  const list = typeof cats.toArray === 'function' ? cats.toArray() : (Array.isArray(cats) ? cats : []);
  return list.some(c => (typeof c === 'string' ? c : c && c.name) === name);
}

function buildPostMap() {
  const map = new Map();
  const posts = hexo.locals.get('posts');
  if (!posts) return map;
  posts.forEach(post => {
    const key = '/' + String(post.path || '').replace(/^\/+/, '').replace(/index\.html$/, '');
    const decoded = safeDecode(key);
    const slug = decoded.replace(/\/+$/, '').split('/').pop() || '';
    const override = POSTER_OVERRIDES[slug] || {};
    const isShort = hasCategory(post, '短说');
    const topic = override.topic !== undefined
      ? override.topic
      : (isShort ? `短说 <br> ${formatDate(post.date)}` : null);
    const color = override.color === 'black'
      ? 'black'
      : (override.color === 'white' ? 'white' : null);
    map.set(decoded, {
      position: topic ? 'top' : 'bottom',
      topic,
      headline: override.headline || (post.banner && typeof post.banner === 'object' ? post.banner.headline : null),
      caption: override.caption || (post.banner && typeof post.banner === 'object' ? post.banner.tagline : null),
      color
    });
  });
  return map;
}

function setAttr(tagOpen, name, value) {
  const re = new RegExp(`\\s${name}="[^"]*"`);
  if (re.test(tagOpen)) {
    return tagOpen.replace(re, ` ${name}="${value}"`);
  }
  return tagOpen.replace(/>$/, ` ${name}="${value}">`);
}

function applyTone(tagOpen, color) {
  if (color === 'black') {
    return setAttr(setAttr(tagOpen, 'style', DARK_STYLE), 'data-banner-tone', 'dark');
  }
  if (color === 'white') {
    return setAttr(setAttr(tagOpen, 'style', LIGHT_STYLE), 'data-banner-tone', 'light');
  }
  return tagOpen;
}

hexo.extend.filter.register('after_render:html', function (html, data) {
  if (typeof html !== 'string' || (!html.includes('cover-info') && !html.includes('data-text-adaptive="split"'))) {
    return html;
  }
  const postMap = buildPostMap();

  // 1) 首页/列表页卡片：恢复 topic、position="top/bottom"、headline/caption <br> 与黑白配色
  html = html.replace(
    /(<a\b[^>]*class="[^"]*post-card[^"]*photo[^"]*"[^>]*href="([^"]+)"[^>]*>\s*)(<div\b[^>]*class="cover"[^>]*>)([\s\S]*?)(<div\b[^>]*class="cover-info"[^>]*>)(<div\b[^>]*class="text headline">)([\s\S]*?)(<\/div>)(?:(<div\b[^>]*class="text caption">)([\s\S]*?)(<\/div>))?/g,
    (match, prefix, href, coverOpen, mid, infoOpen, hlOpen, hlText, hlClose, capOpen, capText, capClose) => {
      const normalized = safeDecode(href).replace(/index\.html$/, '');
      const meta = postMap.get(normalized);
      if (!meta) return match;

      const nextCoverOpen = setAttr(coverOpen, 'position', meta.position);
      let nextInfoOpen = setAttr(infoOpen, 'position', meta.position);
      nextInfoOpen = applyTone(nextInfoOpen, meta.color);

      const topicHtml = meta.topic
        ? `<div class="text topic">${sanitizeInlineBreaks(meta.topic)}</div>`
        : '';
      const nextHl = meta.headline ? sanitizeInlineBreaks(meta.headline) : hlText;
      let nextCap = '';
      if (capOpen) {
        nextCap = `${capOpen}${meta.caption ? sanitizeInlineBreaks(meta.caption) : capText}${capClose}`;
      } else if (meta.caption) {
        nextCap = `<div class="text caption">${sanitizeInlineBreaks(meta.caption)}</div>`;
      }
      return `${prefix}${nextCoverOpen}${mid}${nextInfoOpen}${topicHtml}${hlOpen}${nextHl}${hlClose}${nextCap}`;
    }
  );

  // 2) 文章详情页横幅：同步黑白文字配色
  const pagePath = data && data.page && data.page.path
    ? safeDecode('/' + String(data.page.path).replace(/^\/+/, '').replace(/index\.html$/, ''))
    : '';
  const pageMeta = pagePath ? postMap.get(pagePath) : null;
  if (pageMeta && pageMeta.color) {
    html = html.replace(
      /<div class="content" data-text-adaptive="split">/,
      tag => applyTone(tag, pageMeta.color)
    );
  }

  return html;
});
