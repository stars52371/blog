# CryStaR的ICU · 个人博客

线上地址：[blog.crystar.icu](https://blog.crystar.icu/)

使用 [Hexo 8](https://hexo.io/) + [Stellar](https://github.com/xaoxuu/hexo-theme-stellar) 主题构建，通过 Vercel 自动部署，评论基于 Twikoo。文章更新频率低且完全随缘。

## 本地常用命令

```shell
# 安装依赖（Node.js 26.x；Vercel 通过 package.json engines.node 指定）
npm install

# 本地预览
npx hexo server

# 新建文章
npx hexo new "文章标题"

# 静态构建
npm run build
```

## 目录说明

- `source/_posts/`：文章 Markdown（短说带 `poster.topic`，常规文章无 `topic`）
- `source/explore/`：探索页（嵌入 `panel.html`，已加入 `skip_render`）
- `source/friends/`、`source/_data/links/`：友链页面与数据
- `_config.yml` / `_config.stellar.yml`：Hexo 与 Stellar 主题配置
