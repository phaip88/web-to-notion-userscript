// ==UserScript==
// @name         通用网页导出到 Notion
// @namespace    https://notion.so/
// @version      2.0.0
// @description  将当前页面正文导出到 Notion，支持图片、附件、代码块、表格，并保留统一风格面板与进度提示
// @author       flobby
// @license      MIT
// @match        http://*/*
// @match        https://*/*
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_xmlhttpRequest
// @connect      api.notion.com
// @connect      *.amazonaws.com
// @connect      s3.amazonaws.com
// @connect      *
// @run-at       document-idle
// ==/UserScript==

(function () {
    "use strict";

    const K = {
        PANEL_COLLAPSED: "gn_notion_panel_collapsed",
        ADVANCED_OPEN: "gn_notion_panel_advanced_open",
        PANEL_MINIMIZED: "gn_notion_panel_minimized",
        MINI_POS_X: "gn_notion_mini_pos_x",
        MINI_POS_Y: "gn_notion_mini_pos_y",
        NOTION_API_KEY: "gn_notion_api_key",
        NOTION_PAGE_ID: "gn_notion_page_id",
        NOTION_PANEL_OPEN: "gn_notion_panel_open",
        NOTION_FILE_MODE: "gn_notion_file_mode",
        EXTRACTION_MODE: "gn_notion_extraction_mode",
        CUSTOM_SELECTOR: "gn_notion_custom_selector",
        INCLUDE_METADATA: "gn_notion_include_metadata",
    };

    const DEFAULTS = {
        notionApiKey: "",
        notionPageId: "",
        notionFileMode: "external",
        extractionMode: "auto",
        customSelector: "",
        includeMetadata: true,
    };

    const NOTION_LANGUAGES = new Set([
        "abap", "abc", "agda", "arduino", "ascii art", "assembly", "bash", "basic", "bnf", "c", "c#", "c++",
        "clojure", "coffeescript", "coq", "css", "dart", "dhall", "diff", "docker", "ebnf", "elixir", "elm",
        "erlang", "flow", "fortran", "gherkin", "glsl", "go", "graphql", "groovy", "haskell", "hcl", "html",
        "idris", "java", "javascript", "json", "julia", "kotlin", "latex", "less", "lisp", "livescript",
        "llvm ir", "lua", "makefile", "markdown", "markup", "matlab", "mathematica", "mermaid", "nix",
        "notion formula", "objective-c", "ocaml", "pascal", "perl", "php", "plain text", "powershell",
        "prolog", "protobuf", "purescript", "python", "r", "racket", "reason", "ruby", "rust", "sass",
        "scala", "scheme", "scss", "shell", "smalltalk", "solidity", "sql", "swift", "toml", "typescript",
        "vb.net", "verilog", "vhdl", "visual basic", "webassembly", "xml", "yaml", "java/c/c++/c#"
    ]);

const CONTENT_CANDIDATE_SELECTORS = [
  "article",
  "main",
  "[role='main']",
  ".article-content",
  ".article-body",
  ".entry-content",
  ".post-content",
  ".post-body",
  ".topic-body",
  ".markdown-body",
  ".rich-text",
  ".doc-content",
  ".content",
  ".article",
  ".post",
  ".blog-post",
  ".blog-content",
  ".prose",
  ".notion-page-content",
  ".write",
  ".note-content",
  // Qwen Chat 特定选择器
  "[class*='chat-content']",
  "[class*='message-content']",
  "[class*='conversation']",
  "[class*='response-content']"
];

const STRIP_SELECTORS = [
  "#gn-notion-panel",
  "script",
  "style",
  "noscript",
  "template",
  "svg defs",
  "canvas",
  "header",
  "footer",
  "nav",
  "form",
  "dialog",
  "[role='dialog']",
  "[aria-modal='true']",
  ".modal",
  ".popup",
  ".popover",
  ".toast",
  ".advertisement",
  ".ads",
  ".ad",
  ".share",
  ".social-share",
  ".recommend",
  ".recommendations",
  ".related",
  ".comments",
  "#comments",
  ".comment-list",
  ".sidebar",
  ".toc",
  ".table-of-contents",
  ".breadcrumbs",
  ".breadcrumb",
  ".newsletter",
  ".subscribe",
  ".cookie-banner",
  ".consent-banner",
  ".video-player",
  ".audio-player",
  ".media-player",
  "[class*='player']",
  "[class*='video-container']",
  "[class*='audio-container']",
  "[class*='social']",
  "[class*='share-button']",
  ".decor",
  ".decoration",
  "[class*='divider']:not(hr)",
  ".loading",
  ".spinner",
  "[class*='loading']",
  "[class*='icon']:not([class*='content'])",
  "video",
  "audio",
  "source",
  "track",
  "iframe:not([src*='youtube']):not([src*='vimeo'])",
  // Discourse 论坛特定清理
  "#site-header",
  ".d-header",
  ".header-wrapper",
  ".panel-body-bottom",
  ".topic-navigation",
  ".topic-notifications-button",
  ".topic-footer-main-buttons",
  "#topic-footer-buttons",
  ".topic-footer-mobile-nav",
  ".post-controls",
  ".actions",
  ".post-meta-data",
  ".topic-meta-data",
  ".names.trigger-user-card",
  ".creator",
  ".avatars",
  ".topic-avatar",
  ".topic-poster",
  ".post-menu",
  ".post-controls",
  ".reply",
  ".topic-admin-panel",
  ".suggested-topics",
  ".related-topics",
  "#suggested-topics",
  ".topic-list",
  ".categories-list",
  ".category-list",
  ".category-breadcrumb",
  ".category-header",
  ".extra-info-wrapper",
  ".topic-category",
  ".badge-wrapper",
  ".topic-list-item",
  ".topic-list-bottom",
  "#topic-list",
  ".pagination",
  ".topic-tracking",
  ".timeline-replies",
  ".post-controls .actions",
  ".double-button",
  ".quote-controls",
  ".quote-button",
  ".topic-map",
  ".gap",
  ".topic-hidden",
  ".topic-closing-info",
  "#post-closing",
  ".post-closing",
  ".whisper",
  ".post-type",
  ".small-action",
  ".time-gap",
  ".custom-wrapper",
  ".custom-header",
  ".custom-footer",
  "#custom-header",
  "#custom-footer",
  ".links-section",
  ".user-menu",
  ".search-dropdown",
  ".composer-popup",
  ".d-popup",
  ".notifications",
  ".user-menu-panel",
  "#user-card",
  ".user-card",
  ".group-card"
];

    function absoluteUrl(src) {
        if (!src) return "";
        if (/^https?:\/\//i.test(src)) return src;
        if (src.startsWith("//")) return window.location.protocol + src;
        if (src.startsWith("#")) return "";
        try {
            return new URL(src, window.location.href).href;
        } catch (_) {
            return "";
        }
    }

    function clampInt(n, min, max, fallback) {
        const x = parseInt(String(n), 10);
        if (Number.isNaN(x)) return fallback;
        return Math.max(min, Math.min(max, x));
    }

    function sleep(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
    }

    function truncateText(text, max) {
        if (!text) return "";
        return text.length > max ? text.slice(0, max) : text;
    }

    function toUuid(id) {
        const clean = (id || "").replace(/-/g, "").toLowerCase();
        if (!/^[0-9a-f]{32}$/.test(clean)) return "";
        return `${clean.slice(0, 8)}-${clean.slice(8, 12)}-${clean.slice(12, 16)}-${clean.slice(16, 20)}-${clean.slice(20)}`;
    }

    function normalizeNotionPageId(value) {
        const raw = (value || "").trim();
        if (!raw) return "";

        const directUuid = toUuid(raw);
        if (directUuid) return directUuid;

        const match = raw.match(/[0-9a-fA-F]{32}/);
        if (match) return toUuid(match[0]);

        return "";
    }

function isLinuxDoPage() {
  const host = window.location.hostname.toLowerCase();
  return host === "linux.do" || host === "www.linux.do";
}

function isQwenChatPage() {
  const host = window.location.hostname.toLowerCase();
  return host === "chat.qwen.ai" || host === "qwen.ai";
}

function isDiscourseForum() {
  // 检测 Discourse 论坛的特征
  // 1. 检查是否有 Discourse 特定的 meta 标签
  const generator = document.querySelector('meta[name="generator"]')?.content || "";
  if (generator.toLowerCase().includes("discourse")) return true;
  
  // 2. 检查是否有 Discourse 特定的 HTML 结构
  if (document.querySelector(".discourse")) return true;
  if (document.querySelector("#discourse")) return true;
  
  // 3. 检查是否有 Discourse 特定的 class
  if (document.querySelector(".topic-list")) return true;
  if (document.querySelector(".post-stream")) return true;
  if (document.querySelector(".topic-body .cooked")) return true;
  
  // 4. 检查页面底部是否有 "Powered by Discourse" 文字
  const footer = document.querySelector("#footer") || document.querySelector("footer");
  if (footer && footer.textContent?.includes("Discourse")) return true;
  
  // 5. 检查 URL 模式 /t/topic/
  if (/\/t\/topic\//.test(window.location.pathname)) return true;
  
  return false;
}

    function pickSrcFromSrcset(srcset) {
        if (!srcset) return "";
        const first = srcset
            .split(",")
            .map((item) => item.trim().split(/\s+/)[0])
            .find(Boolean);
        return first || "";
    }

    function getElementSourceUrl(el) {
        if (!el || !(el instanceof Element)) return "";
        const direct = el.getAttribute("src") || el.getAttribute("data-src") || el.getAttribute("data-original") || "";
        if (direct) return absoluteUrl(direct);

        const srcset = el.getAttribute("srcset") || el.getAttribute("data-srcset") || "";
        const srcsetUrl = pickSrcFromSrcset(srcset);
        if (srcsetUrl) return absoluteUrl(srcsetUrl);

        const source = el.querySelector("source[src], source[srcset]");
        if (source) {
            return getElementSourceUrl(source);
        }

        return "";
    }

    function normalizeLanguage(lang) {
        if (!lang) return "plain text";
        const lower = lang.toLowerCase().trim();
        if (NOTION_LANGUAGES.has(lower)) return lower;
        const aliases = {
            auto: "plain text",
            text: "plain text",
            plaintext: "plain text",
            md: "markdown",
            js: "javascript",
            jsx: "javascript",
            ts: "typescript",
            tsx: "typescript",
            sh: "shell",
            zsh: "shell",
            bash: "bash",
            py: "python",
            rb: "ruby",
            rs: "rust",
            go: "go",
            yml: "yaml",
            jsonc: "json",
            htmlmixed: "html",
            csharp: "c#",
            cs: "c#",
            cpp: "c++",
            dockerfile: "docker",
        };
        return aliases[lower] || "plain text";
    }

    function splitLongText(text, annotations) {
        const maxLength = 2000;
        const chunks = [];
        let remaining = text || "";
        while (remaining.length > 0) {
            const chunk = remaining.slice(0, maxLength);
            chunks.push({
                type: "text",
                text: { content: chunk },
                annotations: { ...annotations },
            });
            remaining = remaining.slice(maxLength);
        }
        return chunks;
    }

    function splitRichTextBlocks(blockType, richTextArray, extraProps) {
        const MAX_RICH_TEXT = 100;
        if (richTextArray.length <= MAX_RICH_TEXT) {
            return [{ type: blockType, [blockType]: { rich_text: richTextArray, ...(extraProps || {}) } }];
        }
        const blocks = [];
        for (let i = 0; i < richTextArray.length; i += MAX_RICH_TEXT) {
            blocks.push({
                type: blockType,
                [blockType]: { rich_text: richTextArray.slice(i, i + MAX_RICH_TEXT), ...(extraProps || {}) },
            });
        }
        return blocks;
    }

    function normalizeRichTextArray(richTextArray, fallbackText) {
        const MAX_RICH_TEXT = 100;
        if (!Array.isArray(richTextArray) || richTextArray.length === 0) {
            return splitLongText(fallbackText || "", {});
        }
        if (richTextArray.length <= MAX_RICH_TEXT) {
            return richTextArray;
        }
        const plainText = richTextArray.map((item) => item?.text?.content || "").join("");
        return splitLongText(plainText || fallbackText || "", {}).slice(0, MAX_RICH_TEXT);
    }

    function isProbablyVisible(el) {
        if (!el || !(el instanceof Element)) return false;
        if (el.id === "gn-notion-panel" || el.closest("#gn-notion-panel")) return false;
        const style = window.getComputedStyle(el);
        if (style.display === "none" || style.visibility === "hidden") return false;
        if (el.getAttribute("aria-hidden") === "true") return false;
        return true;
    }

    function getSiteName() {
        const ogSiteName = document.querySelector("meta[property='og:site_name']")?.content?.trim();
        if (ogSiteName) return ogSiteName;
        return window.location.hostname;
    }

    function getArticleTitle() {
        const ogTitle = document.querySelector("meta[property='og:title']")?.content?.trim();
        const h1 = document.querySelector("h1")?.textContent?.trim();
        const title = ogTitle || h1 || document.title || window.location.href;
        return truncateText(title.replace(/\s+/g, " ").trim(), 200);
    }

    function getByline() {
        const selectors = [
            "meta[name='author']",
            "meta[property='article:author']",
            ".author",
            ".byline",
            "[rel='author']",
            ".article-author"
        ];
        for (const selector of selectors) {
            const el = document.querySelector(selector);
            if (!el) continue;
            const content = el.getAttribute("content") || el.textContent || "";
            const value = content.trim();
            if (value) return truncateText(value, 120);
        }
        return "";
    }

    function cleanClone(root) {
        const clone = root.cloneNode(true);
        STRIP_SELECTORS.forEach((selector) => {
            clone.querySelectorAll(selector).forEach((el) => el.remove());
        });

        clone.querySelectorAll("img, source").forEach((el) => {
            const src = getElementSourceUrl(el);
            const srcset = el.getAttribute("srcset") || el.getAttribute("data-srcset") || "";
            if (!el.getAttribute("src") && src) {
                el.setAttribute("src", src);
            }
            if (!el.getAttribute("srcset") && srcset) {
                el.setAttribute("srcset", srcset);
            }
        });

        clone.querySelectorAll("a[href]").forEach((el) => {
            const href = el.getAttribute("href") || "";
            const full = absoluteUrl(href);
            if (full) el.setAttribute("href", full);
        });

  clone.querySelectorAll("iframe, video, audio").forEach((el) => {
    const src = getElementSourceUrl(el);
    if (!src) {
      el.remove();
      return;
    }
    const replacement = document.createElement("p");
    const link = document.createElement("a");
    link.href = src;
    link.textContent = `嵌入内容: ${src}`;
    replacement.appendChild(link);
    el.replaceWith(replacement);
  });

  // 完全移除视频和音频元素（这些通常是界面装饰或不需要的嵌入内容）
  clone.querySelectorAll("video, audio, source, track").forEach((el) => {
    el.remove();
  });

  // 移除纯装饰性的 iframe（保留有价值的视频嵌入如 YouTube、Vimeo）
  clone.querySelectorAll("iframe").forEach((el) => {
    const src = el.getAttribute("src") || "";
    const isValuableEmbed = /youtube|vimeo|dailymotion|bilibili/i.test(src);
    if (!isValuableEmbed) {
      el.remove();
      return;
    }
    // 有价值的嵌入内容转为链接
    const replacement = document.createElement("p");
    const link = document.createElement("a");
    link.href = src;
    link.textContent = `嵌入内容: ${src}`;
    replacement.appendChild(link);
    el.replaceWith(replacement);
  });

  // 直接移除 SVG 元素，不保留任何文字（避免"SVG 图形"等无用文字污染）
  clone.querySelectorAll("svg").forEach((el) => {
    el.remove();
  });

  // 移除所有按钮元素（按钮通常不是正文内容）
  clone.querySelectorAll("button").forEach((el) => {
    el.remove();
  });

  // 清理空的段落和容器
  clone.querySelectorAll("p, div, span").forEach((el) => {
    const text = (el.textContent || "").trim();
    // 如果元素为空或只包含空白字符，则移除
    if (!text && el.querySelectorAll("img, video, audio, iframe, svg").length === 0) {
      el.remove();
    }
  });

  // 清理包含"SVG"文字的段落（之前SVG替换留下的残留）
  clone.querySelectorAll("p").forEach((el) => {
    const text = (el.textContent || "").trim();
    if (text === "SVG 图形" || text === "SVG" || /^SVG\s*图形?\s*$/.test(text)) {
      el.remove();
    }
  });

        return clone;
    }

    function scoreCandidate(el) {
        if (!el || !isProbablyVisible(el)) return -1;
        const text = (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
        const textLength = text.length;
        if (textLength < 120) return -1;

        const paragraphCount = el.querySelectorAll("p").length;
        const headingCount = el.querySelectorAll("h1, h2, h3, h4").length;
        const imageCount = el.querySelectorAll("img").length;
        const listCount = el.querySelectorAll("li").length;
        const articleBonus = /article|content|body|entry|post|markdown|rich|doc|main/i.test(el.className + " " + el.id) ? 250 : 0;
        const penalty = el.querySelectorAll("nav, aside, form").length * 60;

        return textLength + paragraphCount * 120 + headingCount * 60 + listCount * 18 + imageCount * 24 + articleBonus - penalty;
    }

    function resolveCustomRoot(selector) {
        if (!selector) return null;
        try {
            return document.querySelector(selector);
        } catch (_) {
            return null;
        }
    }

function findBestContentRoot(settings) {
  if (isLinuxDoPage()) {
    const linuxDoResult = findLinuxDoMainPostRoot();
    if (linuxDoResult) return linuxDoResult;
  }

  if (isDiscourseForum()) {
    const discourseResult = findDiscoursePostRoot();
    if (discourseResult) return discourseResult;
  }

  if (isQwenChatPage()) {
    const qwenChatResult = findQwenChatRoot();
    if (qwenChatResult) return qwenChatResult;
  }

  if (settings.extractionMode === "custom") {
            const customRoot = resolveCustomRoot(settings.customSelector.trim());
            if (customRoot) {
                return { root: customRoot, selectorUsed: settings.customSelector.trim(), mode: "custom" };
            }
        }

        const candidates = [];
        CONTENT_CANDIDATE_SELECTORS.forEach((selector) => {
            document.querySelectorAll(selector).forEach((el) => {
                const score = scoreCandidate(el);
                if (score > 0) candidates.push({ el, selector, score });
            });
        });

        if (candidates.length > 0) {
            candidates.sort((a, b) => b.score - a.score);
            return { root: candidates[0].el, selectorUsed: candidates[0].selector, mode: "auto" };
        }

        const bodyCandidates = Array.from(document.body.querySelectorAll("div, section"))
            .map((el) => ({ el, selector: "body fallback", score: scoreCandidate(el) }))
            .filter((item) => item.score > 0)
            .sort((a, b) => b.score - a.score);

        if (bodyCandidates.length > 0) {
            return { root: bodyCandidates[0].el, selectorUsed: bodyCandidates[0].selector, mode: "fallback" };
        }

        return { root: document.body, selectorUsed: "document.body", mode: "fallback" };
    }

function findLinuxDoMainPostRoot() {
  const selectors = [
    "#post_1 .topic-body .cooked",
    "article#post_1 .cooked",
    "article[data-post-number='1'] .cooked",
    "article[data-post-id] .topic-body .cooked",
    ".topic-post:first-of-type .topic-body .cooked",
    ".topic-post:first-of-type .cooked",
    ".post-stream .topic-post .topic-body .cooked"
  ];

  for (const selector of selectors) {
    const root = document.querySelector(selector);
    const text = (root?.innerText || root?.textContent || "").replace(/\s+/g, " ").trim();
    if (root && text.length > 80) {
      return { root, selectorUsed: selector, mode: "linuxdo-main-post" };
    }
  }

  return null;
}

function findDiscoursePostRoot() {
  const selectors = [
    "#post_1 .topic-body .cooked",
    "article#post_1 .cooked",
    "article[data-post-number='1'] .cooked",
    "article[data-post-id] .topic-body .cooked",
    ".topic-post:first-of-type .topic-body .cooked",
    ".topic-post:first-of-type .cooked",
    ".post-stream .topic-post:first-of-type .topic-body .cooked",
    ".post-stream article:first-of-type .cooked"
  ];

  for (const selector of selectors) {
    const root = document.querySelector(selector);
    const text = (root?.innerText || root?.textContent || "").replace(/\s+/g, " ").trim();
    if (root && text.length > 50) {
      return { root, selectorUsed: selector, mode: "discourse-main-post" };
    }
  }

  return null;
}

function findQwenChatRoot() {
  // Qwen Chat 页面的特定选择器
  // 根据实际页面结构，AI 回复内容通常在特定的容器中
  const selectors = [
    // Qwen Chat 主要内容区域
    "[class*='chat-message'][class*='assistant']",
    "[class*='message'][class*='assistant']",
    "[class*='response']",
    ".response-content",
    "[class*='answer']",
    // 尝试找到包含标题 h1 的内容区域
    "[class*='content']:has(h1)",
    "[class*='content']:has(h2)",
    // 备用选择器
    "[class*='conversation'] [class*='content']",
    "main [class*='content']",
    // Qwen Chat 特有的内容容器
    "[class*='markdown']",
    "[class*='prose']"
  ];

  for (const selector of selectors) {
    try {
      const elements = document.querySelectorAll(selector);
      for (const el of elements) {
        const text = (el?.innerText || el?.textContent || "").replace(/\s+/g, " ").trim();
        // 寻找内容较长的元素（正文内容，至少200字符）
        if (text.length > 200) {
          return { root: el, selectorUsed: selector, mode: "qwen-chat" };
        }
      }
    } catch (_) {
      // 忽略无效选择器
    }
  }

  // 备用：尝试找到包含标题的最近容器
  const headings = document.querySelectorAll("h1, h2");
  for (const h of headings) {
    // 向上查找包含标题的容器
    let parent = h.parentElement;
    let iterations = 0;
    while (parent && iterations < 10) {
      const text = (parent?.innerText || parent?.textContent || "").replace(/\s+/g, " ").trim();
      if (text.length > 500) {
        return { root: parent, selectorUsed: "heading-parent", mode: "qwen-chat-fallback" };
      }
      parent = parent.parentElement;
      iterations++;
    }
  }

  return null;
}

function extractPageData(settings) {
  if (isLinuxDoPage()) {
    const linuxDoData = extractLinuxDoPageData();
    if (linuxDoData) return linuxDoData;
  }

  if (isDiscourseForum()) {
    const discourseData = extractDiscoursePageData();
    if (discourseData) return discourseData;
  }

  const title = getArticleTitle();
        const author = getByline();
        const siteName = getSiteName();
        const { root, selectorUsed, mode } = findBestContentRoot(settings);
        const cleanedRoot = cleanClone(root);
        const html = cleanedRoot.innerHTML || "";
        const text = (cleanedRoot.innerText || cleanedRoot.textContent || "").replace(/\s+/g, " ").trim();
        if (!text) {
            throw new Error("未识别到可导出的正文内容，请尝试自定义选择器");
        }
        return {
            title,
            url: window.location.href,
            siteName,
            author,
            selectorUsed,
            extractionMode: mode,
            html,
            textLength: text.length,
        };
    }

    function getLinuxDoAuthor() {
        const selectors = [
            "#post_1 .topic-meta-data .creator .username",
            "#post_1 .topic-meta-data .creator a",
            ".topic-post:first-of-type .topic-meta-data .creator .username",
            ".topic-post:first-of-type .topic-meta-data .creator a"
        ];
        for (const selector of selectors) {
            const text = document.querySelector(selector)?.textContent?.trim();
            if (text) return truncateText(text, 120);
        }
        return "";
    }

function extractLinuxDoPageData() {
  const linuxDoRoot = findLinuxDoMainPostRoot();
  if (!linuxDoRoot) return null;

  const title = truncateText(
    (document.querySelector("#topic-title .fancy-title")?.textContent || document.querySelector(".fancy-title")?.textContent || getArticleTitle())
    .replace(/\s+/g, " ")
    .trim(),
    200
  );
  const author = getLinuxDoAuthor() || getByline();
  const siteName = "LINUX DO";
  const cleanedRoot = cleanClone(linuxDoRoot.root);
  const html = cleanedRoot.innerHTML || "";
  const text = (cleanedRoot.innerText || cleanedRoot.textContent || "").replace(/\s+/g, " ").trim();
  if (!text) {
    throw new Error("未识别到 Linux.do 主帖正文");
  }

  return {
    title,
    url: window.location.href,
    siteName,
    author,
    selectorUsed: linuxDoRoot.selectorUsed,
    extractionMode: linuxDoRoot.mode,
    html,
    textLength: text.length,
  };
}

function getDiscourseAuthor() {
  const selectors = [
    "#post_1 .topic-meta-data .names .username",
    "#post_1 .topic-meta-data .creator .username",
    "#post_1 .names.trigger-user-card .username",
    "article#post_1 .topic-meta-data .username",
    ".topic-post:first-of-type .topic-meta-data .username",
    ".topic-post:first-of-type .creator .username",
    ".post-stream article:first-of-type .username"
  ];
  for (const selector of selectors) {
    const text = document.querySelector(selector)?.textContent?.trim();
    if (text) return truncateText(text, 120);
  }
  return "";
}

function getDiscourseTitle() {
  const selectors = [
    "#topic-title .fancy-title",
    ".fancy-title",
    ".topic-title",
    "h1 a[href*='/t/']",
    "h1.title",
    "#topic .title"
  ];
  for (const selector of selectors) {
    const el = document.querySelector(selector);
    if (el) {
      const text = el.textContent?.replace(/\s+/g, " ").trim() || "";
      if (text.length > 5) return truncateText(text, 200);
    }
  }
  return getArticleTitle();
}

function extractDiscoursePageData() {
  const discourseRoot = findDiscoursePostRoot();
  if (!discourseRoot) return null;

  const title = getDiscourseTitle();
  const author = getDiscourseAuthor() || getByline();
  const siteName = document.querySelector('meta[property="og:site_name"]')?.content?.trim() || window.location.hostname;
  
  const cleanedRoot = cleanClone(discourseRoot.root);
  const html = cleanedRoot.innerHTML || "";
  const text = (cleanedRoot.innerText || cleanedRoot.textContent || "").replace(/\s+/g, " ").trim();
  if (!text) {
    throw new Error("未识别到 Discourse 主帖正文");
  }

  return {
    title,
    url: window.location.href,
    siteName,
    author,
    selectorUsed: discourseRoot.selectorUsed,
    extractionMode: discourseRoot.mode,
    html,
    textLength: text.length,
  };
}

    function cookedToNotionBlocks(cookedHtml, settings) {
        const parser = new DOMParser();
        const doc = parser.parseFromString(cookedHtml || "", "text/html");
        const root = doc.body;
        const blocks = [];
        const fileMode = settings?.notion?.fileMode || "external";
        const MAX_RICH_TEXT = 100;

        function serializeRichText(node) {
            const result = [];

            function pushText(text, annotations, linkUrl) {
                const chunks = splitLongText(text, annotations);
                chunks.forEach((chunk) => {
                    if (linkUrl) chunk.text.link = { url: linkUrl };
                    result.push(chunk);
                });
            }

            function walk(n, annotations) {
                if (!n) return;
                if (n.nodeType === Node.TEXT_NODE) {
                    const text = n.nodeValue || "";
                    if (text) pushText(text, annotations || {});
                    return;
                }
                if (n.nodeType !== Node.ELEMENT_NODE) return;

                const el = n;
                const tag = el.tagName.toLowerCase();

                if (tag === "br") {
                    pushText("\n", annotations || {});
                    return;
                }

                if (tag === "a") {
                    const href = absoluteUrl(el.getAttribute("href") || "");
                    Array.from(el.childNodes).forEach((child) => {
                        if (child.nodeType === Node.TEXT_NODE) {
                            const text = child.nodeValue || "";
                            if (text) pushText(text, annotations || {}, href || undefined);
                        } else {
                            walkWithLink(child, annotations || {}, href || undefined);
                        }
                    });
                    return;
                }

                if (tag === "strong" || tag === "b") {
                    Array.from(el.childNodes).forEach((child) => walk(child, { ...(annotations || {}), bold: true }));
                    return;
                }
                if (tag === "em" || tag === "i") {
                    Array.from(el.childNodes).forEach((child) => walk(child, { ...(annotations || {}), italic: true }));
                    return;
                }
                if (tag === "s" || tag === "strike" || tag === "del") {
                    Array.from(el.childNodes).forEach((child) => walk(child, { ...(annotations || {}), strikethrough: true }));
                    return;
                }
                if (tag === "code") {
                    const text = el.textContent || "";
                    if (text) pushText(text, { ...(annotations || {}), code: true });
                    return;
                }
                if (tag === "img") {
                    const alt = (el.getAttribute("alt") || "").trim();
                    if (alt && alt.length <= 8) {
                        pushText(alt, annotations || {});
                    }
                    return;
                }

                Array.from(el.childNodes).forEach((child) => walk(child, annotations || {}));
            }

            function walkWithLink(n, annotations, href) {
                if (!n) return;
                if (n.nodeType === Node.TEXT_NODE) {
                    const text = n.nodeValue || "";
                    if (text) pushText(text, annotations, href);
                    return;
                }
                if (n.nodeType !== Node.ELEMENT_NODE) return;

                const el = n;
                const tag = el.tagName.toLowerCase();
                if (tag === "strong" || tag === "b") {
                    Array.from(el.childNodes).forEach((child) => walkWithLink(child, { ...annotations, bold: true }, href));
                    return;
                }
                if (tag === "em" || tag === "i") {
                    Array.from(el.childNodes).forEach((child) => walkWithLink(child, { ...annotations, italic: true }, href));
                    return;
                }
                if (tag === "s" || tag === "strike" || tag === "del") {
                    Array.from(el.childNodes).forEach((child) => walkWithLink(child, { ...annotations, strikethrough: true }, href));
                    return;
                }
                if (tag === "code") {
                    const text = el.textContent || "";
                    if (text) pushText(text, { ...annotations, code: true }, href);
                    return;
                }
                if (tag === "br") {
                    pushText("\n", annotations, href);
                    return;
                }
                Array.from(el.childNodes).forEach((child) => walkWithLink(child, annotations, href));
            }

            walk(node, {});
            return result;
        }

        function processMediaBlock(url, type, fileName) {
            if (!url) return null;
            if (fileMode === "skip") return null;

            if (type === "image") {
                if (fileMode === "upload") {
                    return {
                        type: "image",
                        image: { type: "external", external: { url } },
                        _needsUpload: true,
                        _originalUrl: url,
                        _fileType: "image",
                    };
                }
                return {
                    type: "image",
                    image: { type: "external", external: { url } },
                };
            }

            if (fileMode === "upload") {
                return {
                    type: "file",
                    file: {
                        type: "external",
                        external: { url },
                        caption: [{ type: "text", text: { content: fileName || "attachment" } }],
                    },
                    _needsUpload: true,
                    _originalUrl: url,
                    _fileType: "file",
                    _fileName: fileName || "attachment",
                };
            }

            return {
                type: "file",
                file: {
                    type: "external",
                    external: { url },
                    caption: [{ type: "text", text: { content: fileName || "attachment" } }],
                },
            };
        }

        function processChildren(container) {
            const childBlocks = [];
            Array.from(container.children).forEach((child) => {
                const result = processElementToBlock(child);
                if (Array.isArray(result)) childBlocks.push(...result);
                else if (result) childBlocks.push(result);
            });
            return childBlocks;
        }

        function processList(listEl, ordered) {
            const items = [];
            Array.from(listEl.children).forEach((li) => {
                if (li.tagName.toLowerCase() !== "li") return;
                const clone = li.cloneNode(true);
                clone.querySelectorAll("ul, ol").forEach((nested) => nested.remove());
                const richText = serializeRichText(clone);
                const nestedChildren = [];
                Array.from(li.children).forEach((child) => {
                    const tag = child.tagName.toLowerCase();
                    if (tag === "ul") nestedChildren.push(...processList(child, false));
                    if (tag === "ol") nestedChildren.push(...processList(child, true));
                });
                if (richText.length === 0 && nestedChildren.length === 0) return;
                const type = ordered ? "numbered_list_item" : "bulleted_list_item";
                items.push({
                    type,
                    [type]: {
                        rich_text: normalizeRichTextArray(richText, clone.textContent || ""),
                        ...(nestedChildren.length ? { children: nestedChildren.slice(0, 100) } : {}),
                    },
                });
            });
            return items;
        }

        function processElementToBlock(el) {
            if (!el || el.nodeType !== Node.ELEMENT_NODE) return null;
            const tag = el.tagName.toLowerCase();

            if (["section", "article", "main", "div"].includes(tag)) {
                const text = (el.textContent || "").trim();
                if (!text && el.querySelectorAll("img, table, pre, ul, ol, blockquote").length === 0) return null;
                return processChildren(el);
            }

            if (tag === "hr") {
                return { type: "divider", divider: {} };
            }

            if (/^h[1-6]$/.test(tag)) {
                const level = Math.min(parseInt(tag.slice(1), 10), 3);
                const richText = serializeRichText(el);
                if (richText.length === 0) return null;
                return { type: `heading_${level}`, [`heading_${level}`]: { rich_text: normalizeRichTextArray(richText, el.textContent || "") } };
            }

            if (tag === "p") {
                const paragraphBlocks = [];
                const richText = serializeRichText(el);
                if (richText.length > 0) {
                    paragraphBlocks.push(...splitRichTextBlocks("paragraph", richText));
                }
                Array.from(el.querySelectorAll("img")).forEach((img) => {
                    const src = getElementSourceUrl(img);
                    const media = processMediaBlock(src, "image");
                    if (media) paragraphBlocks.push(media);
                });
                Array.from(el.querySelectorAll("a[href]")).forEach((a) => {
                    const href = absoluteUrl(a.getAttribute("href") || "");
                    const hasOnlyText = a.querySelectorAll("img").length === 0;
                    if (!href || !hasOnlyText) return;
                    const lowerHref = href.toLowerCase();
                    const isDownload = /(\.pdf|\.zip|\.docx?|\.xlsx?|\.pptx?|\.csv|\.txt|\.epub|\.mp3|\.mp4|\.mov|\.webm)(\?|#|$)/.test(lowerHref);
                    if (!isDownload) return;
                    const media = processMediaBlock(href, "file", (a.textContent || "").trim() || href.split("/").pop() || "attachment");
                    if (media) paragraphBlocks.push(media);
                });
                if (!paragraphBlocks.length) return null;
                return paragraphBlocks;
            }

            if (tag === "blockquote") {
                const richText = serializeRichText(el);
                if (richText.length === 0) {
                    const children = processChildren(el);
                    if (!children.length) return null;
                    return { type: "quote", quote: { rich_text: [{ type: "text", text: { content: "引用内容" } }], children: children.slice(0, 100) } };
                }
                return { type: "quote", quote: { rich_text: normalizeRichTextArray(richText, el.textContent || "") } };
            }

            if (tag === "pre") {
                const codeEl = el.querySelector("code");
                const langClass = codeEl?.getAttribute("class") || el.getAttribute("data-language") || "";
                const rawLang = (langClass.match(/lang(?:uage)?-([a-z0-9_+-]+)/i) || [])[1] || "plain text";
                const lang = normalizeLanguage(rawLang);
                const code = (codeEl ? codeEl.textContent : el.textContent) || "";
                if (!code) return null;
                return {
                    type: "code",
                    code: {
                        language: lang,
                        rich_text: normalizeRichTextArray(splitLongText(code, {}), code),
                    },
                };
            }

            if (tag === "ul") return processList(el, false);
            if (tag === "ol") return processList(el, true);

            if (tag === "table") {
                const rows = [];
                const allRows = el.querySelectorAll("tr");
                allRows.forEach((tr) => {
                    const cells = [];
                    tr.querySelectorAll("th, td").forEach((cell) => {
                        const richText = serializeRichText(cell);
                        cells.push(normalizeRichTextArray(richText, cell.textContent || ""));
                    });
                    if (cells.length) rows.push({ cells });
                });
                if (!rows.length) return null;
                const tableWidth = Math.max(...rows.map((row) => row.cells.length));
                return {
                    type: "table",
                    table: {
                        table_width: tableWidth,
                        has_column_header: !!el.querySelector("th"),
                        has_row_header: false,
                        children: rows.map((row) => ({ type: "table_row", table_row: { cells: row.cells } })),
                    },
                };
            }

            if (tag === "figure") {
                const mediaBlocks = [];
                const img = el.querySelector("img");
                if (img) {
                    const src = getElementSourceUrl(img);
                    const media = processMediaBlock(src, "image");
                    if (media) mediaBlocks.push(media);
                }
                const caption = el.querySelector("figcaption");
                if (caption) {
                    const richText = serializeRichText(caption);
                    if (richText.length) mediaBlocks.push(...splitRichTextBlocks("paragraph", richText));
                }
                return mediaBlocks.length ? mediaBlocks : processChildren(el);
            }

            if (tag === "img") {
                const src = getElementSourceUrl(el);
                return processMediaBlock(src, "image");
            }

            if (tag === "a") {
                const href = absoluteUrl(el.getAttribute("href") || "");
                const text = (el.textContent || "").trim();
                if (!href || !text) return null;
                const lowerHref = href.toLowerCase();
                const isFile = /(\.pdf|\.zip|\.docx?|\.xlsx?|\.pptx?|\.csv|\.txt|\.epub|\.mp3|\.mp4|\.mov|\.webm)(\?|#|$)/.test(lowerHref);
                if (isFile) return processMediaBlock(href, "file", text || href.split("/").pop() || "attachment");
                return {
                    type: "paragraph",
                    paragraph: {
                        rich_text: [{ type: "text", text: { content: text, link: { url: href } } }],
                    },
                };
            }

            if (["dl"].includes(tag)) {
                const blocks = [];
                Array.from(el.children).forEach((child) => {
                    const richText = serializeRichText(child);
                    if (richText.length) blocks.push(...splitRichTextBlocks("paragraph", richText));
                });
                return blocks;
            }

            return processChildren(el);
        }

        Array.from(root.children).forEach((child) => {
            const result = processElementToBlock(child);
            if (Array.isArray(result)) blocks.push(...result);
            else if (result) blocks.push(result);
        });

        if (!blocks.length) {
            const text = (root.textContent || "").trim();
            if (text) {
                blocks.push(...splitRichTextBlocks("paragraph", splitLongText(text, {})));
            }
        }

        return blocks;
    }

    function createNotionPage(title, blocks, apiKey, parentPageId) {
        return new Promise((resolve, reject) => {
            const normalizedPageId = normalizeNotionPageId(parentPageId);
            if (!normalizedPageId) {
                reject(new Error("父页面 ID 无效，请填写 Notion 页面 URL 或 32 位页面 ID"));
                return;
            }
            const initialBlocks = blocks.slice(0, 100);
            const remainingBlocks = blocks.slice(100);
            const requestData = {
                parent: { type: "page_id", page_id: normalizedPageId },
                properties: {
                    title: { title: [{ text: { content: truncateText(title || "Untitled", 200) } }] },
                },
                children: initialBlocks,
            };

            GM_xmlhttpRequest({
                method: "POST",
                url: "https://api.notion.com/v1/pages",
                headers: {
                    Authorization: `Bearer ${apiKey}`,
                    "Content-Type": "application/json",
                    "Notion-Version": "2022-06-28",
                },
                data: JSON.stringify(requestData),
                onload: async (response) => {
                    try {
                        if (response.status !== 200) {
                            reject(new Error(`创建页面失败: ${response.status} ${response.statusText}\n${response.responseText}`));
                            return;
                        }
                        const data = JSON.parse(response.responseText);
                        if (remainingBlocks.length > 0) {
                            await appendBlocksToPage(data.id, remainingBlocks, apiKey);
                        }
                        resolve(data);
                    } catch (error) {
                        reject(error);
                    }
                },
                onerror: (error) => reject(new Error(`网络请求失败: ${error}`)),
            });
        });
    }

    function appendBlocksToPage(pageId, blocks, apiKey) {
        return new Promise((resolve, reject) => {
            const chunks = [];
            for (let i = 0; i < blocks.length; i += 100) {
                chunks.push(blocks.slice(i, i + 100));
            }

            let completed = 0;

            const appendChunk = (chunk) => new Promise((res, rej) => {
                GM_xmlhttpRequest({
                    method: "PATCH",
                    url: `https://api.notion.com/v1/blocks/${pageId}/children`,
                    headers: {
                        Authorization: `Bearer ${apiKey}`,
                        "Content-Type": "application/json",
                        "Notion-Version": "2022-06-28",
                    },
                    data: JSON.stringify({ children: chunk }),
                    onload: (response) => {
                        if (response.status === 200) {
                            completed += 1;
                            ui.setStatus(`追加内容中 (${completed}/${chunks.length})`, "#a855f7");
                            res();
                            return;
                        }
                        rej(new Error(`追加内容失败: ${response.status} ${response.statusText}`));
                    },
                    onerror: (error) => rej(new Error(`网络请求失败: ${error}`)),
                });
            });

            (async () => {
                try {
                    for (const chunk of chunks) {
                        await appendChunk(chunk);
                        await sleep(300);
                    }
                    resolve();
                } catch (error) {
                    reject(error);
                }
            })();
        });
    }

    function createFileUpload(filename, contentType, apiKey) {
        return new Promise((resolve, reject) => {
            GM_xmlhttpRequest({
                method: "POST",
                url: "https://api.notion.com/v1/file_uploads",
                headers: {
                    Authorization: `Bearer ${apiKey}`,
                    "Content-Type": "application/json",
                    "Notion-Version": "2022-06-28",
                },
                data: JSON.stringify({ mode: "single_part", filename, content_type: contentType }),
                onload: (response) => {
                    if (response.status === 200) {
                        resolve(JSON.parse(response.responseText));
                        return;
                    }
                    reject(new Error(`创建文件上传失败: ${response.status}\n${response.responseText || ""}`));
                },
                onerror: (error) => reject(new Error(`网络请求失败: ${error}`)),
            });
        });
    }

    function sendFileUpload(uploadUrl, blob, contentType, apiKey, filename) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
                const boundary = "----WebKitFormBoundary" + Math.random().toString(36).slice(2);
                const arrayBuffer = reader.result;
                const uint8Array = new Uint8Array(arrayBuffer);
                const header = `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${contentType}\r\n\r\n`;
                const headerBytes = new TextEncoder().encode(header);
                const footerBytes = new TextEncoder().encode(`\r\n--${boundary}--\r\n`);
                const body = new Uint8Array(headerBytes.length + uint8Array.length + footerBytes.length);
                body.set(headerBytes, 0);
                body.set(uint8Array, headerBytes.length);
                body.set(footerBytes, headerBytes.length + uint8Array.length);

                GM_xmlhttpRequest({
                    method: "POST",
                    url: uploadUrl,
                    headers: {
                        Authorization: `Bearer ${apiKey}`,
                        "Notion-Version": "2022-06-28",
                        "Content-Type": `multipart/form-data; boundary=${boundary}`,
                    },
                    data: body.buffer,
                    binary: true,
                    onload: (response) => {
                        if (response.status === 200 || response.status === 204) {
                            resolve();
                            return;
                        }
                        reject(new Error(`上传文件失败: ${response.status}\n${response.responseText || ""}`));
                    },
                    onerror: (error) => reject(new Error(`网络请求失败: ${error}`)),
                });
            };
            reader.onerror = () => reject(new Error("读取文件数据失败"));
            reader.readAsArrayBuffer(blob);
        });
    }

    function isSupportedFileType(ext) {
        const supported = [
            "aac", "adts", "mid", "midi", "mp3", "mpga", "m4a", "m4b", "mp4", "oga", "ogg", "wav", "wma",
            "pdf", "txt", "json", "doc", "dot", "docx", "dotx", "xls", "xlt", "xla", "xlsx", "xltx",
            "ppt", "pot", "pps", "ppa", "pptx", "potx",
            "gif", "heic", "jpeg", "jpg", "png", "svg", "tif", "tiff", "webp", "ico",
            "amv", "asf", "wmv", "avi", "f4v", "flv", "gifv", "m4v", "mkv", "webm", "mov", "qt", "mpeg",
            "zip", "csv", "epub"
        ];
        return supported.includes((ext || "").toLowerCase());
    }

    function guessExtensionFromMime(contentType) {
        const mimeToExt = {
            "audio/aac": "aac",
            "audio/midi": "midi",
            "audio/mpeg": "mp3",
            "audio/mp4": "m4a",
            "audio/ogg": "ogg",
            "audio/wav": "wav",
            "audio/x-ms-wma": "wma",
            "application/pdf": "pdf",
            "text/plain": "txt",
            "application/json": "json",
            "application/msword": "doc",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
            "application/vnd.ms-excel": "xls",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
            "application/vnd.ms-powerpoint": "ppt",
            "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
            "image/gif": "gif",
            "image/heic": "heic",
            "image/jpeg": "jpg",
            "image/png": "png",
            "image/svg+xml": "svg",
            "image/tiff": "tiff",
            "image/webp": "webp",
            "image/vnd.microsoft.icon": "ico",
            "video/x-amv": "amv",
            "video/x-ms-asf": "wmv",
            "video/x-msvideo": "avi",
            "video/x-f4v": "f4v",
            "video/x-flv": "flv",
            "video/mp4": "mp4",
            "video/webm": "webm",
            "video/quicktime": "mov",
            "video/mpeg": "mpeg",
            "application/zip": "zip",
            "text/csv": "csv",
            "application/epub+zip": "epub",
        };
        return mimeToExt[(contentType || "").toLowerCase()] || "";
    }

    function sanitizeFilename(filename) {
        return (filename || "file")
            .replace(/[\\/:*?"<>|]+/g, "-")
            .replace(/\s+/g, " ")
            .trim();
    }

    function downloadAsBlob(fileUrl) {
        if (/^(data|blob):/i.test(fileUrl)) {
            return fetch(fileUrl).then((response) => {
                if (!response.ok) throw new Error(`下载失败: ${response.status}`);
                return response.blob();
            });
        }

        return new Promise((resolve, reject) => {
            GM_xmlhttpRequest({
                method: "GET",
                url: fileUrl,
                responseType: "blob",
                onload: (response) => {
                    if (response.status >= 200 && response.status < 300 && response.response) {
                        resolve(response.response);
                        return;
                    }
                    reject(new Error(`下载失败: ${response.status}`));
                },
                onerror: (error) => reject(new Error(`下载失败: ${error}`)),
            });
        });
    }

    async function uploadFileToNotion(fileUrl, apiKey, originalFileName) {
        const urlObj = new URL(fileUrl);
        let ext = (urlObj.pathname.split(".").pop() || "").toLowerCase();
        if (originalFileName) {
            const origExt = (originalFileName.split(".").pop() || "").toLowerCase();
            if (/^[a-z0-9]+$/i.test(origExt) && origExt.length <= 10) ext = origExt;
        }
        if (!/^[a-z0-9]+$/i.test(ext)) ext = "";

        const blob = await downloadAsBlob(fileUrl);

        const extToContentType = {
            aac: "audio/aac",
            adts: "audio/aac",
            mid: "audio/midi",
            midi: "audio/midi",
            mp3: "audio/mpeg",
            mpga: "audio/mpeg",
            m4a: "audio/mp4",
            m4b: "audio/mp4",
            oga: "audio/ogg",
            ogg: "audio/ogg",
            wav: "audio/wav",
            wma: "audio/x-ms-wma",
            pdf: "application/pdf",
            txt: "text/plain",
            json: "application/json",
            doc: "application/msword",
            dot: "application/msword",
            docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            dotx: "application/vnd.openxmlformats-officedocument.wordprocessingml.template",
            xls: "application/vnd.ms-excel",
            xlt: "application/vnd.ms-excel",
            xla: "application/vnd.ms-excel",
            xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            xltx: "application/vnd.openxmlformats-officedocument.spreadsheetml.template",
            ppt: "application/vnd.ms-powerpoint",
            pot: "application/vnd.ms-powerpoint",
            pps: "application/vnd.ms-powerpoint",
            ppa: "application/vnd.ms-powerpoint",
            pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
            potx: "application/vnd.openxmlformats-officedocument.presentationml.template",
            gif: "image/gif",
            heic: "image/heic",
            jpeg: "image/jpeg",
            jpg: "image/jpeg",
            png: "image/png",
            svg: "image/svg+xml",
            tif: "image/tiff",
            tiff: "image/tiff",
            webp: "image/webp",
            ico: "image/vnd.microsoft.icon",
            amv: "video/x-amv",
            asf: "video/x-ms-asf",
            wmv: "video/x-ms-asf",
            avi: "video/x-msvideo",
            f4v: "video/x-f4v",
            flv: "video/x-flv",
            gifv: "video/x-flv",
            m4v: "video/mp4",
            mp4: "video/mp4",
            mkv: "video/mp4",
            webm: "video/webm",
            mov: "video/quicktime",
            qt: "video/quicktime",
            mpeg: "video/mpeg",
            zip: "application/zip",
            csv: "text/csv",
            epub: "application/epub+zip",
        };

        const contentType = blob.type && blob.type !== "application/octet-stream" ? blob.type : (extToContentType[ext] || "application/octet-stream");
        if (!ext) ext = guessExtensionFromMime(contentType);
        if (!ext || !isSupportedFileType(ext)) throw new Error(`UNSUPPORTED_FILE_TYPE: .${ext || 'unknown'}`);
        const typedBlob = new Blob([blob], { type: contentType });
        const fallbackName = `file-${Date.now()}-${Math.random().toString(36).slice(2, 9)}.${ext}`;
        const filename = sanitizeFilename(originalFileName || fallbackName);
        const fileUpload = await createFileUpload(filename, contentType, apiKey);
        if (!fileUpload?.upload_url) throw new Error("创建文件上传失败: 未返回有效的 upload_url");
        await sendFileUpload(fileUpload.upload_url, typedBlob, contentType, apiKey, filename);
        return fileUpload.id;
    }

    const ui = {
        container: null,
        progressBar: null,
        progressText: null,
        statusText: null,
        btnNotion: null,
        btnOpenNotion: null,
        notionWrap: null,
        advancedWrap: null,
        inputNotionApiKey: null,
        inputNotionPageId: null,
        selNotionFileMode: null,
        selExtractionMode: null,
        inputCustomSelector: null,
        chkIncludeMetadata: null,
        currentUrlText: null,

        init() {
            if (this.container) return;

            const wrap = document.createElement("div");
            wrap.id = "gn-notion-panel";
            wrap.innerHTML = `
<div id="gn-mini-tab" style="
  position:fixed;z-index:99999;
  background:linear-gradient(180deg,rgba(15,23,42,.95),rgba(30,41,59,.98));
  border:1px solid rgba(148,163,184,0.25);border-radius:12px;
  box-shadow:0 24px 60px rgba(2,6,23,.7),0 2px 6px rgba(0,0,0,.45);
  padding:10px 14px;
  font-family:-apple-system,BlinkMacSystemFont,'SF Pro Display','SF Pro Text','Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;
  font-size:12px;color:#e5e7eb;user-select:none;
  cursor:move;display:none;min-width:140px;">
  <div style="display:flex;align-items:center;gap:8px;">
    <span style="font-size:16px;color:#6366f1;">◆</span>
    <button id="gn-mini-export" style="flex:1;border:none;border-radius:8px;padding:7px 12px;font-size:12px;font-weight:700;cursor:pointer;background:#6366f1;color:#fff;transition:all .2s;">导出</button>
    <button id="gn-mini-expand" style="border:none;border-radius:8px;padding:7px 10px;font-size:12px;font-weight:600;cursor:pointer;background:rgba(148,163,184,.2);color:#cbd5e1;transition:all .2s;">展开</button>
  </div>
</div>

<div id="gn-panel-container" style="
  position:fixed;bottom:16px;right:16px;z-index:99999;
  width:340px;max-height:90vh;overflow-y:auto;overflow-x:hidden;
  background:linear-gradient(180deg,rgba(15,23,42,.95),rgba(30,41,59,.98));
  border:1px solid rgba(148,163,184,.25);border-radius:18px;
  box-shadow:0 24px 60px rgba(2,6,23,.7),0 2px 6px rgba(0,0,0,.45);
  font-family:-apple-system,BlinkMacSystemFont,'SF Pro Display','SF Pro Text','Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;
  font-size:13px;color:#e5e7eb;user-select:none;">
  <div id="gn-header" style="display:flex;align-items:center;justify-content:space-between;padding:12px 14px 8px;border-bottom:1px solid rgba(148,163,184,.15);">
    <span style="font-weight:800;font-size:14px;color:#f8fafc;"><span style="color:#6366f1;">◆</span> Web Page Notion Export</span>
    <div style="display:flex;align-items:center;gap:8px;">
      <span id="gn-minimize-btn" style="color:#94a3b8;font-size:14px;cursor:pointer;" title="最小化">−</span>
      <span id="gn-toggle" style="color:#94a3b8;font-size:14px;cursor:pointer;">▾</span>
    </div>
  </div>

  <div id="gn-body" style="padding:10px 14px 14px;">
    <div style="background:rgba(30,41,59,.8);border:1px solid rgba(148,163,184,.15);border-radius:10px;padding:8px 10px;margin-bottom:10px;">
      <div style="display:flex;align-items:center;gap:6px;">
        <div style="flex:1;height:6px;border-radius:99px;background:rgba(148,163,184,.2);overflow:hidden;">
          <div id="gn-progress-fill" style="width:0%;height:100%;background:#6366f1;transition:width .2s;"></div>
        </div>
        <span id="gn-progress-text" style="min-width:60px;text-align:right;font-size:11px;color:#a5b4fc;">准备就绪</span>
      </div>
      <div id="gn-status" style="margin-top:5px;font-size:11px;color:#6ee7b7;word-break:break-all;"></div>
    </div>

    <div style="margin-bottom:10px;background:rgba(15,23,42,.45);border:1px solid rgba(148,163,184,.12);border-radius:10px;padding:9px 10px;">
      <div style="font-size:11px;color:#94a3b8;margin-bottom:4px;">当前页面</div>
      <div id="gn-current-url" style="font-size:11px;line-height:1.45;color:#e2e8f0;word-break:break-all;"></div>
    </div>

    <button id="gn-open-notion" style="width:100%;margin-bottom:10px;display:none;border:none;border-radius:10px;padding:11px 12px;font-size:13px;font-weight:700;cursor:pointer;color:white;background:#10b981;">打开 Notion 页面</button>
    <button id="gn-export-notion" style="width:100%;margin-bottom:10px;border:none;border-radius:10px;padding:11px 12px;font-size:13px;font-weight:700;cursor:pointer;color:white;background:#6366f1;">导出当前页面到 Notion</button>

    <div id="gn-notion-config-toggle" style="display:flex;align-items:center;justify-content:space-between;padding:8px 0;cursor:pointer;font-size:12px;color:#cbd5e1;border-top:1px solid rgba(148,163,184,.1);margin-top:4px;"><span>▸ Notion 连接设置</span><span id="gn-notion-arrow" style="font-size:10px;">▾</span></div>
    <div id="gn-notion-wrap" style="display:none;padding-top:8px;">
      <input id="gn-notion-api-key" type="password" placeholder="Notion API Key" style="width:100%;margin-bottom:6px;background:rgba(15,23,42,.8);color:#e5e7eb;border:1px solid rgba(148,163,184,.3);border-radius:8px;padding:8px 10px;font-size:12px;outline:none;" />
      <input id="gn-notion-page-id" type="text" placeholder="父页面 ID 或 Notion 页面 URL" style="width:100%;margin-bottom:6px;background:rgba(15,23,42,.8);color:#e5e7eb;border:1px solid rgba(148,163,184,.3);border-radius:8px;padding:8px 10px;font-size:12px;outline:none;" />
      <div style="display:flex;gap:8px;align-items:center;margin-bottom:6px;">
        <span style="color:#cbd5e1;font-size:12px;white-space:nowrap;">文件处理：</span>
        <select id="gn-notion-file-mode" style="flex:1;background:rgba(15,23,42,.8);color:#e5e7eb;border:1px solid rgba(148,163,184,.3);border-radius:8px;padding:6px 10px;font-size:12px;outline:none;">
          <option value="external">直接引用（快速）</option>
          <option value="upload">上传到 Notion（推荐）</option>
          <option value="skip">跳过文件</option>
        </select>
      </div>
      <div style="color:#94a3b8;font-size:10px;line-height:1.4;">
        提示：1. 在 Notion Integrations 中创建 Integration<br/>2. 把 Integration 连接到你的父页面<br/>3. 从页面 URL 复制 32 位 Page ID
      </div>
    </div>

    <div id="gn-advanced-toggle" style="display:flex;align-items:center;justify-content:space-between;padding:8px 0;cursor:pointer;font-size:12px;color:#cbd5e1;border-top:1px solid rgba(148,163,184,.1);margin-top:4px;"><span>▸ 页面提取设置</span><span id="gn-advanced-arrow" style="font-size:10px;">▾</span></div>
    <div id="gn-advanced-wrap" style="display:none;padding-top:8px;">
      <div style="display:flex;gap:8px;align-items:center;margin-bottom:8px;">
        <span style="color:#cbd5e1;font-size:12px;white-space:nowrap;">正文来源：</span>
        <select id="gn-extraction-mode" style="flex:1;background:rgba(15,23,42,.8);color:#e5e7eb;border:1px solid rgba(148,163,184,.3);border-radius:8px;padding:6px 10px;font-size:12px;outline:none;">
          <option value="auto">自动识别正文</option>
          <option value="custom">自定义选择器</option>
        </select>
      </div>
      <input id="gn-custom-selector" type="text" placeholder="自定义正文选择器，例如 article 或 .post-content" style="width:100%;margin-bottom:8px;background:rgba(15,23,42,.8);color:#e5e7eb;border:1px solid rgba(148,163,184,.3);border-radius:8px;padding:8px 10px;font-size:12px;outline:none;" />
      <label style="display:flex;align-items:center;gap:6px;color:#cbd5e1;font-size:12px;">
        <input id="gn-include-metadata" type="checkbox" style="accent-color:#6366f1;" /> 添加页面信息块（URL、站点、作者、导出时间）
      </label>
      <div style="color:#94a3b8;font-size:10px;line-height:1.4;margin-top:8px;">
        自动模式会优先识别 article、main、post-content 等常见正文区域；如果识别不准，请切到自定义选择器。
      </div>
    </div>
  </div>
</div>`;

            document.body.appendChild(wrap);
            this.container = wrap;
            this.progressBar = wrap.querySelector("#gn-progress-fill");
            this.progressText = wrap.querySelector("#gn-progress-text");
            this.statusText = wrap.querySelector("#gn-status");
            this.btnNotion = wrap.querySelector("#gn-export-notion");
            this.btnOpenNotion = wrap.querySelector("#gn-open-notion");
            this.notionWrap = wrap.querySelector("#gn-notion-wrap");
            this.advancedWrap = wrap.querySelector("#gn-advanced-wrap");
            this.inputNotionApiKey = wrap.querySelector("#gn-notion-api-key");
            this.inputNotionPageId = wrap.querySelector("#gn-notion-page-id");
            this.selNotionFileMode = wrap.querySelector("#gn-notion-file-mode");
            this.selExtractionMode = wrap.querySelector("#gn-extraction-mode");
            this.inputCustomSelector = wrap.querySelector("#gn-custom-selector");
            this.chkIncludeMetadata = wrap.querySelector("#gn-include-metadata");
            this.currentUrlText = wrap.querySelector("#gn-current-url");

            this.currentUrlText.textContent = window.location.href;

            const notionApiKey = GM_getValue(K.NOTION_API_KEY, DEFAULTS.notionApiKey);
            const notionPageId = GM_getValue(K.NOTION_PAGE_ID, DEFAULTS.notionPageId);
            const notionFileMode = GM_getValue(K.NOTION_FILE_MODE, DEFAULTS.notionFileMode);
            const extractionMode = GM_getValue(K.EXTRACTION_MODE, DEFAULTS.extractionMode);
            const customSelector = GM_getValue(K.CUSTOM_SELECTOR, DEFAULTS.customSelector);
            const includeMetadata = GM_getValue(K.INCLUDE_METADATA, DEFAULTS.includeMetadata);

            this.inputNotionApiKey.value = notionApiKey;
            this.inputNotionPageId.value = notionPageId;
            this.selNotionFileMode.value = notionFileMode;
            this.selExtractionMode.value = extractionMode;
            this.inputCustomSelector.value = customSelector;
            this.chkIncludeMetadata.checked = !!includeMetadata;

            const panelContainer = wrap.querySelector("#gn-panel-container");
            const miniTab = wrap.querySelector("#gn-mini-tab");
            const isMinimized = GM_getValue(K.PANEL_MINIMIZED, false);
            const savedMiniX = GM_getValue(K.MINI_POS_X, null);
            const savedMiniY = GM_getValue(K.MINI_POS_Y, null);

            const ensureMiniTabInBounds = () => {
                const rect = miniTab.getBoundingClientRect();
                const maxX = window.innerWidth - rect.width;
                const maxY = window.innerHeight - rect.height;
                let currentX = rect.left;
                let currentY = rect.top;
                let needsUpdate = false;
                if (currentX < 0 || currentX > maxX || currentY < 0 || currentY > maxY) {
                    currentX = Math.max(0, Math.min(currentX, maxX));
                    currentY = Math.max(0, Math.min(currentY, maxY));
                    needsUpdate = true;
                }
                if (needsUpdate) {
                    miniTab.style.right = "auto";
                    miniTab.style.bottom = "auto";
                    miniTab.style.transform = "none";
                    miniTab.style.left = currentX + "px";
                    miniTab.style.top = currentY + "px";
                    GM_setValue(K.MINI_POS_X, currentX);
                    GM_setValue(K.MINI_POS_Y, currentY);
                }
            };

            if (savedMiniX !== null && savedMiniY !== null) {
                const maxX = window.innerWidth - 140;
                const maxY = window.innerHeight - 50;
                miniTab.style.left = Math.max(0, Math.min(savedMiniX, maxX)) + "px";
                miniTab.style.top = Math.max(0, Math.min(savedMiniY, maxY)) + "px";
            } else {
                miniTab.style.right = "16px";
                miniTab.style.top = "50%";
                miniTab.style.transform = "translateY(-50%)";
            }

            window.addEventListener("resize", () => {
                if (miniTab.style.display !== "none") ensureMiniTabInBounds();
            });

            panelContainer.style.display = isMinimized ? "none" : "block";
            miniTab.style.display = isMinimized ? "block" : "none";

            let isMiniDragging = false;
            let startX = 0;
            let startY = 0;
            let initialX = 0;
            let initialY = 0;

            miniTab.addEventListener("mousedown", (e) => {
                if (e.target.id === "gn-mini-export" || e.target.id === "gn-mini-expand") return;
                isMiniDragging = true;
                startX = e.clientX;
                startY = e.clientY;
                const rect = miniTab.getBoundingClientRect();
                initialX = rect.left;
                initialY = rect.top;
                miniTab.style.right = "auto";
                miniTab.style.bottom = "auto";
                miniTab.style.transform = "none";
                miniTab.style.left = initialX + "px";
                miniTab.style.top = initialY + "px";
                e.preventDefault();
            });

            document.addEventListener("mousemove", (e) => {
                if (!isMiniDragging) return;
                const deltaX = e.clientX - startX;
                const deltaY = e.clientY - startY;
                const maxX = window.innerWidth - miniTab.offsetWidth;
                const maxY = window.innerHeight - miniTab.offsetHeight;
                const newX = Math.max(0, Math.min(initialX + deltaX, maxX));
                const newY = Math.max(0, Math.min(initialY + deltaY, maxY));
                miniTab.style.left = newX + "px";
                miniTab.style.top = newY + "px";
            });

            document.addEventListener("mouseup", () => {
                if (!isMiniDragging) return;
                isMiniDragging = false;
                const rect = miniTab.getBoundingClientRect();
                GM_setValue(K.MINI_POS_X, rect.left);
                GM_setValue(K.MINI_POS_Y, rect.top);
            });

            wrap.querySelector("#gn-minimize-btn").addEventListener("click", (e) => {
                e.stopPropagation();
                panelContainer.style.display = "none";
                miniTab.style.display = "block";
                GM_setValue(K.PANEL_MINIMIZED, true);
            });

            wrap.querySelector("#gn-mini-expand").addEventListener("click", (e) => {
                e.stopPropagation();
                miniTab.style.display = "none";
                panelContainer.style.display = "block";
                GM_setValue(K.PANEL_MINIMIZED, false);
            });

            const toggleIcon = wrap.querySelector("#gn-toggle");
            const bodyDiv = wrap.querySelector("#gn-body");
            const collapsed = GM_getValue(K.PANEL_COLLAPSED, false);
            if (collapsed) {
                bodyDiv.style.display = "none";
                toggleIcon.textContent = "▴";
            }
            toggleIcon.addEventListener("click", (e) => {
                e.stopPropagation();
                const isHidden = bodyDiv.style.display === "none";
                bodyDiv.style.display = isHidden ? "" : "none";
                toggleIcon.textContent = isHidden ? "▾" : "▴";
                GM_setValue(K.PANEL_COLLAPSED, !isHidden);
            });

            const notionBtn = wrap.querySelector("#gn-notion-config-toggle");
            const notionArrow = wrap.querySelector("#gn-notion-arrow");
            const notionPanelOpen = GM_getValue(K.NOTION_PANEL_OPEN, false);
            const notionApiKeyEmpty = !GM_getValue(K.NOTION_API_KEY, "");
            if (notionApiKeyEmpty || notionPanelOpen) {
                this.notionWrap.style.display = "";
                notionArrow.textContent = "▴";
            }
            notionBtn.addEventListener("click", () => {
                const open = this.notionWrap.style.display !== "none";
                this.notionWrap.style.display = open ? "none" : "";
                notionArrow.textContent = open ? "▾" : "▴";
                GM_setValue(K.NOTION_PANEL_OPEN, !open);
            });

            const advancedBtn = wrap.querySelector("#gn-advanced-toggle");
            const advancedArrow = wrap.querySelector("#gn-advanced-arrow");
            const advancedOpen = GM_getValue(K.ADVANCED_OPEN, false);
            if (advancedOpen) {
                this.advancedWrap.style.display = "";
                advancedArrow.textContent = "▴";
            }
            advancedBtn.addEventListener("click", () => {
                const open = this.advancedWrap.style.display !== "none";
                this.advancedWrap.style.display = open ? "none" : "";
                advancedArrow.textContent = open ? "▾" : "▴";
                GM_setValue(K.ADVANCED_OPEN, !open);
            });

            this.inputNotionApiKey.addEventListener("change", () => GM_setValue(K.NOTION_API_KEY, this.inputNotionApiKey.value || ""));
            this.inputNotionPageId.addEventListener("change", () => {
                const normalized = normalizeNotionPageId(this.inputNotionPageId.value || "");
                const toStore = normalized || (this.inputNotionPageId.value || "").trim();
                this.inputNotionPageId.value = toStore;
                GM_setValue(K.NOTION_PAGE_ID, toStore);
            });
            this.selNotionFileMode.addEventListener("change", () => GM_setValue(K.NOTION_FILE_MODE, this.selNotionFileMode.value || DEFAULTS.notionFileMode));
            this.selExtractionMode.addEventListener("change", () => {
                GM_setValue(K.EXTRACTION_MODE, this.selExtractionMode.value || DEFAULTS.extractionMode);
                this.syncAdvancedInputs();
            });
            this.inputCustomSelector.addEventListener("change", () => GM_setValue(K.CUSTOM_SELECTOR, this.inputCustomSelector.value || ""));
            this.chkIncludeMetadata.addEventListener("change", () => GM_setValue(K.INCLUDE_METADATA, !!this.chkIncludeMetadata.checked));

            this.syncAdvancedInputs();
            this.setProgress(0, 1, "准备就绪");
            this.setStatus("", "#6ee7b7");
            this.setBusy(false);
        },

        syncAdvancedInputs() {
            const lockedToLinuxDo = isLinuxDoPage();
            const isCustom = this.selExtractionMode.value === "custom";
            this.selExtractionMode.disabled = lockedToLinuxDo;
            this.selExtractionMode.style.opacity = lockedToLinuxDo ? "0.55" : "1";
            this.inputCustomSelector.disabled = lockedToLinuxDo || !isCustom;
            this.inputCustomSelector.style.opacity = lockedToLinuxDo || !isCustom ? "0.55" : "1";
            if (lockedToLinuxDo) {
                this.selExtractionMode.value = "auto";
                this.inputCustomSelector.placeholder = "linux.do 固定导出主帖正文，不导出评论和楼层";
            } else {
                this.inputCustomSelector.placeholder = "自定义正文选择器，例如 article 或 .post-content";
            }
        },

        refreshPageInfo() {
            if (!this.container) return;
            this.currentUrlText.textContent = window.location.href;
            this.btnOpenNotion.style.display = "none";
            this.btnOpenNotion.onclick = null;
            this.setProgress(0, 1, "准备就绪");
            this.setStatus("", "#6ee7b7");
        },

        getSettings() {
            return {
                extractionMode: this.selExtractionMode.value || DEFAULTS.extractionMode,
                customSelector: this.inputCustomSelector.value || "",
                includeMetadata: !!this.chkIncludeMetadata.checked,
                notion: {
                    apiKey: this.inputNotionApiKey.value || "",
                    pageId: normalizeNotionPageId(this.inputNotionPageId.value || ""),
                    fileMode: this.selNotionFileMode.value || DEFAULTS.notionFileMode,
                },
            };
        },

        setProgress(completed, total, stageText) {
            if (!this.container) this.init();
            total = total || 1;
            const percent = Math.round((completed / total) * 100);
            this.progressBar.style.width = percent + "%";
            this.progressText.textContent = `${stageText} (${completed}/${total}，${percent}%)`;
        },

        setStatus(msg, color) {
            if (!this.container) this.init();
            this.statusText.textContent = msg;
            this.statusText.style.color = color || "#6ee7b7";
        },

        setBusy(busy) {
            if (!this.container) this.init();
            this.btnNotion.disabled = busy;
            this.btnNotion.style.opacity = busy ? "0.6" : "1";
        },
    };

    async function uploadPendingFiles(blocks, apiKey) {
        const fileUrlCache = new Map();
        const filesToUpload = [];

        const collectFiles = (items) => {
            items.forEach((block) => {
                if (block._needsUpload && block._originalUrl && !fileUrlCache.has(block._originalUrl)) {
                    fileUrlCache.set(block._originalUrl, null);
                    filesToUpload.push(block);
                }
                if (block.callout?.children) collectFiles(block.callout.children);
                if (block.quote?.children) collectFiles(block.quote.children);
                if (block.table?.children) collectFiles(block.table.children);
                if (block.numbered_list_item?.children) collectFiles(block.numbered_list_item.children);
                if (block.bulleted_list_item?.children) collectFiles(block.bulleted_list_item.children);
            });
        };

        collectFiles(blocks);
        if (!filesToUpload.length) return blocks;

        ui.setStatus(`正在上传 ${filesToUpload.length} 个文件到 Notion…`, "#6366f1");
        let uploadedCount = 0;
        let failedCount = 0;
        let unsupportedCount = 0;

        for (const fileBlock of filesToUpload) {
            const fileUrl = fileBlock._originalUrl;
            const fileName = fileBlock._fileName || "未命名";
            try {
                const fileUploadId = await uploadFileToNotion(fileUrl, apiKey, fileName);
                fileUrlCache.set(fileUrl, fileUploadId);
                uploadedCount += 1;
            } catch (error) {
                const message = error?.message || String(error);
                if (message.startsWith("UNSUPPORTED_FILE_TYPE")) {
                    unsupportedCount += 1;
                    fileUrlCache.set(fileUrl, "UNSUPPORTED");
                } else {
                    failedCount += 1;
                    fileUrlCache.set(fileUrl, "FAILED");
                }
            }
            ui.setProgress(uploadedCount + failedCount + unsupportedCount, filesToUpload.length, "上传文件");
            await sleep(250);
        }

        const updateFileBlocks = (items) => items.filter((block) => {
            if (block._needsUpload && block._originalUrl) {
                const fileUploadId = fileUrlCache.get(block._originalUrl);
                if (fileUploadId && fileUploadId !== "FAILED" && fileUploadId !== "UNSUPPORTED") {
                    if (block._fileType === "image") {
                        block.image = { type: "file_upload", file_upload: { id: fileUploadId } };
                    } else {
                        block.file = {
                            type: "file_upload",
                            file_upload: { id: fileUploadId },
                            caption: block.file?.caption || [],
                        };
                    }
                    delete block._needsUpload;
                    delete block._originalUrl;
                    delete block._fileType;
                    delete block._fileName;
                    return true;
                }
                delete block._needsUpload;
                delete block._originalUrl;
                delete block._fileType;
                delete block._fileName;
                return true;
            }

            if (block.callout?.children) block.callout.children = updateFileBlocks(block.callout.children);
            if (block.quote?.children) block.quote.children = updateFileBlocks(block.quote.children);
            if (block.table?.children) block.table.children = updateFileBlocks(block.table.children);
            if (block.numbered_list_item?.children) block.numbered_list_item.children = updateFileBlocks(block.numbered_list_item.children);
            if (block.bulleted_list_item?.children) block.bulleted_list_item.children = updateFileBlocks(block.bulleted_list_item.children);
            return true;
        });

        const result = updateFileBlocks(blocks);
        let successMsg = `已上传 ${uploadedCount} 个文件`;
        const details = [];
        if (unsupportedCount > 0) details.push(`${unsupportedCount} 个不支持上传`);
        if (failedCount > 0) details.push(`${failedCount} 个失败`);
        if (details.length) successMsg += ` (${details.join(", ")})`;
        ui.setStatus(successMsg, "#6ee7b7");
        return result;
    }

    function buildMetadataBlocks(pageData, includeMetadata) {
        if (!includeMetadata) return [];
        const now = new Date();
        const infoChildren = [];
        infoChildren.push({
            type: "paragraph",
            paragraph: {
                rich_text: [
                    { type: "text", text: { content: "原始链接: " } },
                    { type: "text", text: { content: pageData.url, link: { url: pageData.url } } },
                ],
            },
        });

        const lines = [
            `站点: ${pageData.siteName || window.location.hostname}`,
            `提取模式: ${pageData.extractionMode}`,
            `正文定位: ${pageData.selectorUsed}`,
            `正文长度: ${pageData.textLength} 字符`,
            `导出时间: ${now.toLocaleString("zh-CN")}`,
        ];
        if (pageData.author) lines.splice(1, 0, `作者: ${pageData.author}`);

        lines.forEach((line) => {
            infoChildren.push({
                type: "paragraph",
                paragraph: { rich_text: [{ type: "text", text: { content: line } }] },
            });
        });

        return [
            {
                type: "callout",
                callout: {
                    icon: { type: "emoji", emoji: "ℹ️" },
                    rich_text: [{ type: "text", text: { content: "页面信息" } }],
                    children: infoChildren,
                },
            },
            { type: "divider", divider: {} },
        ];
    }

    async function exportToNotion() {
        ui.init();

        const panelContainer = document.querySelector("#gn-panel-container");
        const miniTab = document.querySelector("#gn-mini-tab");
        const wasMinimized = GM_getValue(K.PANEL_MINIMIZED, false);
        if (wasMinimized) {
            miniTab.style.display = "none";
            panelContainer.style.display = "block";
            GM_setValue(K.PANEL_MINIMIZED, false);
        }

        ui.setBusy(true);
        ui.setStatus(isLinuxDoPage() ? "正在识别 Linux.do 主帖正文…" : "正在识别页面正文…", "#6366f1");
        ui.setProgress(0, 4, "准备中");

        try {
            const settings = ui.getSettings();
            if (!settings.notion.apiKey) {
                ui.notionWrap.style.display = "";
                ui.container.querySelector("#gn-notion-arrow").textContent = "▴";
                GM_setValue(K.NOTION_PANEL_OPEN, true);
                ui.setStatus("⚠️ 请先配置 Notion API Key", "#facc15");
                ui.setBusy(false);
                return;
            }
            if (!settings.notion.pageId) {
                ui.notionWrap.style.display = "";
                ui.container.querySelector("#gn-notion-arrow").textContent = "▴";
                GM_setValue(K.NOTION_PANEL_OPEN, true);
                ui.setStatus("⚠️ 请先配置有效的 Notion 父页面 ID 或页面 URL", "#facc15");
                ui.setBusy(false);
                return;
            }
            if (settings.extractionMode === "custom" && !settings.customSelector.trim()) {
                ui.setStatus("⚠️ 已选择自定义选择器，请填写正文选择器", "#facc15");
                ui.setBusy(false);
                return;
            }

            const pageData = extractPageData(settings);
            ui.setProgress(1, 4, "正文识别完成");
            ui.setStatus("正在转换为 Notion 格式…", "#6366f1");

            let blocks = [];
            blocks.push(...buildMetadataBlocks(pageData, settings.includeMetadata));
            blocks.push(...cookedToNotionBlocks(pageData.html, settings));
            if (!blocks.length) throw new Error("正文转换后为空，请尝试自定义选择器");

            ui.setProgress(2, 4, "内容转换完成");

            if (settings.notion.fileMode === "upload") {
                blocks = await uploadPendingFiles(blocks, settings.notion.apiKey);
            }

            ui.setProgress(3, 4, "正在创建页面");
            ui.setStatus("正在创建 Notion 页面…", "#6366f1");
            const pageDataResult = await createNotionPage(pageData.title, blocks, settings.notion.apiKey, settings.notion.pageId);

            ui.setProgress(4, 4, "导出完成");
            ui.setStatus(`✅ 已导出到 Notion: ${pageDataResult.url}`, "#6ee7b7");
            ui.btnOpenNotion.style.display = "";
            ui.btnOpenNotion.onclick = () => window.open(pageDataResult.url, "_blank");

            setTimeout(() => {
                if (confirm("导出成功！是否打开 Notion 页面？")) {
                    window.open(pageDataResult.url, "_blank");
                }
            }, 500);
        } catch (error) {
            ui.setStatus("导出失败：" + (error?.message || error), "#fecaca");
            alert("Notion 导出失败：" + (error?.message || error));
        } finally {
            ui.setBusy(false);
        }
    }

    let lastUrl = "";

    function isSupportedPage() {
        const protocol = window.location.protocol;
        if (protocol !== "http:" && protocol !== "https:") return false;
        const host = window.location.hostname;
        return host !== "www.notion.so" && host !== "notion.so";
    }

    function init() {
        if (ui.container && !document.body.contains(ui.container)) {
            ui.container = null;
        }

        if (!isSupportedPage()) {
            if (ui.container) ui.container.style.display = "none";
            return;
        }

        if (!ui.container) {
            ui.init();
            ui.btnNotion.addEventListener("click", exportToNotion);
            const miniExportBtn = document.querySelector("#gn-mini-export");
            if (miniExportBtn) miniExportBtn.addEventListener("click", exportToNotion);
        }

        ui.container.style.display = "";
        ui.refreshPageInfo();
    }

    function checkUrlChange() {
        const currentUrl = window.location.href;
        if (currentUrl !== lastUrl) {
            lastUrl = currentUrl;
            init();
        }
    }

    (function immediateInit() {
        lastUrl = window.location.href;
        init();
    })();

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", () => {
            lastUrl = window.location.href;
            init();
        });
    }

    window.addEventListener("load", () => {
        lastUrl = window.location.href;
        init();
    });

    window.addEventListener("popstate", () => setTimeout(checkUrlChange, 50));

    const originalPushState = history.pushState;
    const originalReplaceState = history.replaceState;

    history.pushState = function (...args) {
        originalPushState.apply(this, args);
        setTimeout(checkUrlChange, 50);
        setTimeout(checkUrlChange, 200);
    };

    history.replaceState = function (...args) {
        originalReplaceState.apply(this, args);
        setTimeout(checkUrlChange, 50);
        setTimeout(checkUrlChange, 200);
    };

    const bodyObserver = new MutationObserver(() => {
        if (ui.container && !document.body.contains(ui.container)) {
            ui.container = null;
        }
        if (!ui.container && isSupportedPage()) {
            init();
            return;
        }
        if (ui.container && ui.container.style.display === "none" && isSupportedPage()) {
            ui.container.style.display = "";
            ui.refreshPageInfo();
        }
    });

    if (document.body) {
        bodyObserver.observe(document.body, { childList: true, subtree: false });
    } else {
        document.addEventListener("DOMContentLoaded", () => {
            bodyObserver.observe(document.body, { childList: true, subtree: false });
        });
    }

    setInterval(checkUrlChange, 500);
})();
