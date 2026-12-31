import { execSync } from "node:child_process";
import { themes as prismThemes } from "prism-react-renderer";
import type { Config } from "@docusaurus/types";
import type * as Preset from "@docusaurus/preset-classic";

function gitRepoAvailable(): boolean {
    try {
        execSync("git rev-parse --is-inside-work-tree", { stdio: "ignore" });
        return true;
    } catch {
        return false;
    }
}

const config: Config = {
    title: "1Claw Docs",
    tagline: "Identity and Authorization for AI Agents",
    favicon: "favicon.ico",
    url: "https://1claw.co",
    baseUrl: "/docs/",
    organizationName: "1claw",
    projectName: "1claw-docs",
    onBrokenLinks: "throw",
    // SSR/SSG: Docusaurus build produces static HTML for every page (including index).
    trailingSlash: false,
    markdown: {
        mermaid: true,
        hooks: {
            onBrokenMarkdownLinks: "warn",
        },
    },
    i18n: {
        defaultLocale: "en",
        locales: ["en"],
    },
    presets: [
        [
            "classic",
            {
                docs: {
                    routeBasePath: "/",
                    sidebarPath: "./sidebars.ts",
                    editUrl: undefined,
                    showLastUpdateTime: gitRepoAvailable(),
                    showLastUpdateAuthor: false,
                },
                blog: false,
                theme: {
                    customCss: "./src/css/custom.css",
                },
                sitemap: {
                    // Emit a real <lastmod> per page, derived from git last-commit
                    // date (showLastUpdateTime is enabled above, so the metadata is
                    // already collected). This is read from the PRESET sitemap
                    // options — themeConfig.sitemap is NOT read by the plugin.
                    // NB: requires full git history at build time; a shallow
                    // (depth=1) CI clone blanks the dates.
                    lastmod: "date",
                    changefreq: "weekly",
                    priority: 0.5,
                    // Routes carry the /docs/ baseUrl.
                    ignorePatterns: ["/docs/tags/**", "/docs/search"],
                    // 1claw.co 308s /docs/ to /docs; list the home where it lands.
                    createSitemapItems: async ({ defaultCreateSitemapItems, ...params }) =>
                        (await defaultCreateSitemapItems(params)).map((item) =>
                            item.url === "https://1claw.co/docs/" ? { ...item, url: "https://1claw.co/docs" } : item,
                        ),
                },
                gtag: {
                    trackingID: "G-333VRQ54M7",
                    anonymizeIP: true,
                },
            } satisfies Preset.Options,
        ],
    ],
    headTags: [
        {
            // Apollo website visitor tracking (same app id as 1claw.co).
            tagName: "script",
            attributes: {},
            innerHTML:
                'function initApollo(){var n=Math.random().toString(36).substring(7),o=document.createElement("script");o.src="https://assets.apollo.io/micro/website-tracker/tracker.iife.js?nocache="+n,o.async=!0,o.defer=!0,o.onload=function(){window.trackingFunctions.onLoad({appId:"6aff5ccf0299f700186577f3"})},document.head.appendChild(o)}initApollo();',
        },
        {
            tagName: "link",
            attributes: {
                rel: "apple-touch-icon",
                href: "/favicon/apple-touch-icon.png",
            },
        },
        {
            tagName: "link",
            attributes: {
                rel: "icon",
                type: "image/png",
                sizes: "32x32",
                href: "/favicon/favicon-32.png",
            },
        },
        {
            tagName: "link",
            attributes: {
                rel: "icon",
                type: "image/png",
                sizes: "16x16",
                href: "/favicon/favicon-16.png",
            },
        },
        {
            tagName: "script",
            attributes: { type: "application/ld+json" },
            innerHTML: JSON.stringify({
                "@context": "https://schema.org",
                "@graph": [
                    {
                        "@type": "Organization",
                        "@id": "https://1claw.co/#organization",
                        name: "1Claw",
                        url: "https://1claw.co",
                        logo: {
                            "@type": "ImageObject",
                            url: "https://1claw.co/logos/png/1claw-round-black.png",
                        },
                        sameAs: ["https://github.com/1clawAI", "https://x.com/1clawAI"],
                    },
                    {
                        "@type": "WebSite",
                        "@id": "https://1claw.co/docs/#website",
                        url: "https://1claw.co",
                        name: "1Claw Docs",
                        publisher: { "@id": "https://1claw.co/#organization" },
                        potentialAction: {
                            "@type": "SearchAction",
                            target: {
                                "@type": "EntryPoint",
                                urlTemplate: "https://1claw.co/docs/?q={search_term_string}",
                            },
                            "query-input": "required name=search_term_string",
                        },
                    },
                ],
            }),
        },
    ],
    themeConfig: {
        image: "img/og-docs.png",
        docs: {
            sidebar: {
                hideable: true,
                autoCollapseCategories: true,
            },
        },
        navbar: {
            title: "1Claw",
            logo: {
                alt: "1Claw",
                src: "img/logo.svg",
                srcDark: "img/logo-dark.svg",
                height: 22,
                width: 22,
                href: "https://1claw.co",
            },
            items: [
                { to: "/docs/intro", label: "Docs", position: "left" },
                { to: "/docs/vaults/overview", label: "Vaults", position: "left" },
                { to: "/docs/agents/overview", label: "Agents", position: "left" },
                {
                    type: "dropdown",
                    label: "Build",
                    position: "left",
                    items: [
                        { to: "/docs/automations/overview", label: "Automations" },
                        { to: "/docs/runtimes/overview", label: "Runtimes" },
                        { to: "/docs/cards/overview", label: "Cards" },
                        { to: "/docs/treasury/overview", label: "Treasury" },
                        { to: "/docs/sharing/overview", label: "Sharing" },
                        { to: "/docs/risk-engine/overview", label: "Risk Engine" },
                    ],
                },
                {
                    type: "dropdown",
                    label: "Developers",
                    position: "left",
                    items: [
                        { to: "/docs/platform-api/overview", label: "Platform API" },
                        { to: "/docs/dashboard/overview", label: "Dashboard" },
                        { to: "/docs/sdks/overview", label: "SDKs" },
                        { to: "/docs/integrations/overview", label: "Integrations" },
                        { to: "/docs/category/guides", label: "Guides" },
                        { to: "/docs/reference/api-reference", label: "API Reference" },
                    ],
                },
                { type: "search", position: "right" },
                {
                    href: "https://github.com/1clawAI",
                    label: "GitHub",
                    position: "right",
                },
            ],
        },
        footer: {
            links: [
                { label: "Privacy", href: "https://1claw.co/privacy" },
                { label: "Terms", href: "https://1claw.co/terms" },
                { label: "GitHub", href: "https://github.com/1clawAI" },
                { label: "Status", href: "https://1claw.co/status" },
                { label: "Support (Telegram)", href: "https://t.me/+jG4Rm7XHJ79mNDRh" },
            ],
            copyright:
                'Copyright © 1Claw Enterprises, Inc. These docs are licensed PolyForm Noncommercial 1.0.0. The SDK, CLI and MCP server are MIT. <a href="/docs/concepts/licensing">Licensing and commercial use</a>.',
        },
        prism: {
            theme: prismThemes.github,
            darkTheme: prismThemes.dracula,
            additionalLanguages: [
                "bash",
                "json",
                "typescript",
                "python",
                "http",
            ],
        },
        metadata: [
            {
                name: "description",
                content:
                    "1Claw documentation: cloud HSM secrets manager for humans and AI agents. Human API, Agent API, MCP server, SDKs, OpenClaw plugin, and guides.",
            },
            {
                name: "keywords",
                content:
                    "1Claw, HSM, secrets manager, AI agents, API keys, Claude, MCP, Model Context Protocol, zero trust, cloud HSM, vault, Cursor, OpenClaw, documentation",
            },
            { name: "llms-txt", content: "https://1claw.co/docs/llms.txt" },
            { property: "og:type", content: "website" },
            { property: "og:image", content: "https://1claw.co/docs/img/og-docs.png" },
            { property: "og:image:width", content: "1200" },
            { property: "og:image:height", content: "630" },
            { property: "og:site_name", content: "1Claw Docs" },
            { property: "og:locale", content: "en_US" },
            { name: "twitter:card", content: "summary_large_image" },
            { name: "twitter:image", content: "https://1claw.co/docs/img/og-docs.png" },
        ],
        // Sitemap is configured in the preset above. themeConfig.sitemap is NOT
        // read by @docusaurus/plugin-sitemap, so a block here is dead config —
        // removed to avoid the impression that lastmod/ignorePatterns live here.
    } satisfies Preset.ThemeConfig,
    themes: [
        "@docusaurus/theme-mermaid",
        [
            "@easyops-cn/docusaurus-search-local",
            {
                hashed: true,
                indexBlog: false,
                docsRouteBasePath: "/",
                highlightSearchTermsOnTargetPage: true,
                searchResultContextMaxLength: 80,
            },
        ],
    ],
    plugins: [
        // Moved pages are answered with a server 301 by the main site before
        // the /docs rewrite (dashboard src/lib/docs-redirects.ts), not with
        // client redirect stub pages: a stub is a 200 page with a meta
        // refresh, which crawlers index as a thin page of its own.
        "docusaurus-plugin-copy-page-button",
        require("./src/plugins/json-ld-postbuild.js"),
        function excludeNodeModulesMdx() {
            return {
                name: "exclude-node-modules-mdx",
                configureWebpack() {
                    return {
                        module: {
                            rules: [
                                {
                                    test: /\.(?:md|mdx)$/,
                                    include: /node_modules/,
                                    use: [],
                                    type: "javascript/auto",
                                },
                            ],
                        },
                    };
                },
            };
        },
    ],
};

export default config;
