/* global hexo */
'use strict';

// 在 Stellar v2 中，首页/列表卡片的 post_card.ejs 默认对 title 和 caption 执行 escape_html，
// 导致文章里的 <br> 换行只在详情页横幅生效、首页卡片失效；
// 同时部分左亮右暗的自定义封面会被 adaptive-text.js 误判为白字。
// 本脚本通过 after_render:html 在不修改 node_modules 的前提下：
//   1. 将文章 Front Matter 的 banner.headline / banner.tagline（保留 <br>）回填到首页/列表卡片；
//   2. 保持 <title>、search.json、sitemap 等纯文本干净；
//   3. 按明确配色表覆盖浅色/深色封面的文字变量（利用 adaptive-text.js 跳过内联 --text-banner 的机制）。

const DARK_TEXT_KEYS = new Set([
  '用AI搓了一堆没用的小玩意儿',
  '基地车还没展开先把活干了',
  '我回来了',
  '吃海带',
  '深圳两月记'
]);

const LIGHT_TEXT_KEYS = new Set([
  '深圳两个月'
]);

const DARK_STYLE = '--text-banner:#1b1f24;--text-banner-theme:rgba(27,31,36,0.78);';
const LIGHT_STYLE = '--text-banner:#ffffff;--text-banner-theme:rgba(255,255,255,0.86);';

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

function buildPostMap() {
  const map = new Map();
  const posts = hexo.locals.get('posts');
  if (!posts) return map;
  posts.forEach(post => {
    const key = '/' + String(post.path || '').replace(/^\/+/, '').replace(/index\.html$/, '');
    const decoded = safeDecode(key);
    const slug = decoded.replace(/\/+$/, '').split('/').pop() || '';
    const tone = DARK_TEXT_KEYS.has(slug)
      ? 'dark'
      : (LIGHT_TEXT_KEYS.has(slug) ? 'light' : null);
    map.set(decoded, {
      headline: post.banner && typeof post.banner === 'object' ? post.banner.headline : null,
      tagline: post.banner && typeof post.banner === 'object' ? post.banner.tagline : null,
      tone
    });
  });
  return map;
}

function injectStyleAttr(tagOpen, styleValue, dataTone) {
  let out = tagOpen;
  if (!/\bstyle=/.test(out)) {
    out = out.replace(/>$/, ` style="${styleValue}">`);
  }
  if (dataTone && !/\bdata-banner-tone=/.test(out)) {
    out = out.replace(/>$/, ` data-banner-tone="${dataTone}">`);
  }
  return out;
}

hexo.extend.filter.register('after_render:html', function (html, data) {
  if (typeof html !== 'string' || (!html.includes('cover-info') && !html.includes('data-text-adaptive="split"'))) {
    return html;
  }
  const postMap = buildPostMap();

  // 1) 首页/列表页卡片：回填 banner.headline / banner.tagline（含 <br>）及明确文字配色
  html = html.replace(
    /(<a\b[^>]*class="[^"]*post-card[^"]*photo[^"]*"[^>]*href="([^"]+)"[^>]*>[\s\S]*?)(<div\b[^>]*class="cover-info"[^>]*>)(<div\b[^>]*class="text headline">)([\s\S]*?)(<\/div>)(?:(<div\b[^>]*class="text caption">)([\s\S]*?)(<\/div>))?/g,
    (match, prefix, href, infoOpen, hlOpen, hlText, hlClose, capOpen, capText, capClose) => {
      const normalized = safeDecode(href).replace(/index\.html$/, '');
      const meta = postMap.get(normalized);
      if (!meta) return match;

      let nextInfoOpen = infoOpen;
      if (meta.tone === 'dark') {
        nextInfoOpen = injectStyleAttr(nextInfoOpen, DARK_STYLE, 'dark');
      } else if (meta.tone === 'light') {
        nextInfoOpen = injectStyleAttr(nextInfoOpen, LIGHT_STYLE, 'light');
      }

      const nextHl = meta.headline ? sanitizeInlineBreaks(meta.headline) : hlText;
      let nextCap = '';
      if (capOpen) {
        nextCap = `${capOpen}${meta.tagline ? sanitizeInlineBreaks(meta.tagline) : capText}${capClose}`;
      } else if (meta.tagline) {
        nextCap = `<div class="text caption">${sanitizeInlineBreaks(meta.tagline)}</div>`;
      }
      return `${prefix}${nextInfoOpen}${hlOpen}${nextHl}${hlClose}${nextCap}`;
    }
  );

  // 2) 文章详情页横幅：同步明确文字配色，避免浅色封面被 adaptive-text 误选白字
  const pagePath = data && data.page && data.page.path
    ? safeDecode('/' + String(data.page.path).replace(/^\/+/, '').replace(/index\.html$/, ''))
    : '';
  const pageMeta = pagePath ? postMap.get(pagePath) : null;
  if (pageMeta && pageMeta.tone) {
    const styleVal = pageMeta.tone === 'dark' ? DARK_STYLE : LIGHT_STYLE;
    html = html.replace(
      /<div class="content" data-text-adaptive="split">/,
      tag => injectStyleAttr(tag, styleVal, pageMeta.tone)
    );
  }

  return html;
});
