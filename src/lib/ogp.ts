import { getCollection, type CollectionEntry } from "astro:content";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import { join, resolve } from "node:path";
// フォントとキャラ画像は ?inline でバンドルに埋め込む（prerender時の実ファイル参照は dist 側で解決できないため）
// @ts-ignore: バイナリアセットのインライン読み込み
import regularFontDataUri from "../assets/fonts/NotoSansJP-Regular.otf?inline";
// @ts-ignore: バイナリアセットのインライン読み込み
import boldFontDataUri from "../assets/fonts/NotoSansJP-Bold.otf?inline";
// @ts-ignore: バイナリアセットのインライン読み込み
import characterDataUri from "../assets/ogp/character-lie.png?inline";
// @ts-ignore: バイナリアセットのインライン読み込み
import characterAiSlopDataUri from "../assets/ogp/character-lie-aislop.png?inline";
import satori from "satori";
import { Resvg } from "@resvg/resvg-js";
import {
  getLocalizedSlugPath,
  isPostLocale,
  isPublishedPost,
  type PostLocale,
} from "@/lib/content";

// 動的OGP画像の生成（1200x630）。
// デザインは Figma「MyLogs OGP」で確定したもの:
// 白カード / 左上にカテゴリチップと日付 / タイトル中央 / description はタイトルの左端揃え /
// 下端に GitHub 言語ゲージ風バー / 右下にドット絵ちびキャラ（寝そべり、透過PNG）。

const WIDTH = 1200;
const HEIGHT = 630;
const OGP_TEMPLATE_VERSION = "v1";
const OGP_CACHE_DIR = resolve(process.cwd(), ".cache/ogp");

const COLORS = {
  text: "#171717",
  description: "#525252",
  date: "#737373",
  border: "#696945",
  chipBlog: { color: "#3B82F6", background: "#EFF4FE" },
  chipArticle: { color: "#F97316", background: "#FEF5EE" },
  // GitHub 言語ゲージ風バー（左から Go / Rust / Nix / TypeScript / Astro）
  // 幅は Figma モックの実測値
  gauge: [
    { width: 330, color: "#00ADD8" },
    { width: 296, color: "#DEA584" },
    { width: 249, color: "#7EBAE4" },
    { width: 166, color: "#3178C6" },
    { width: 103, color: "#FF5D01" },
  ],
} as const;

export type OgKind = "blog" | "article";

let assetsPromise: Promise<{
  fonts: any[];
  characterSrc: string;
  characterAiSlopSrc: string;
}> | null = null;

function dataUriToBuffer(uri: string) {
  return Buffer.from(uri.slice(uri.indexOf(",") + 1), "base64");
}

function loadAssets() {
  if (!assetsPromise) {
    assetsPromise = (async () => {
      return {
        fonts: [
          {
            name: "Noto Sans JP",
            data: dataUriToBuffer(regularFontDataUri as unknown as string),
            weight: 400,
            style: "normal",
          },
          {
            name: "Noto Sans JP",
            data: dataUriToBuffer(boldFontDataUri as unknown as string),
            weight: 700,
            style: "normal",
          },
        ],
        characterSrc: characterDataUri as unknown as string,
        characterAiSlopSrc: characterAiSlopDataUri as unknown as string,
      };
    })();
  }
  return assetsPromise;
}

function formatDate(date: Date) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}.${m}.${d}`;
}

// 日本語は全角幅、英数字は約0.55として加重長で見積もる
function weightedLength(text: string) {
  return [...text].reduce(
    (sum, ch) => sum + (ch.charCodeAt(0) > 0xff ? 1 : 0.55),
    0,
  );
}

// 加重長ベースの切り詰め（lineClamp が効かない環境でもはみ出さないための担保）
function truncateWeighted(text: string, max: number) {
  if (weightedLength(text) <= max) return text;
  let acc = 0;
  let out = "";
  for (const ch of text) {
    acc += ch.charCodeAt(0) > 0xff ? 1 : 0.55;
    if (acc > max) break;
    out += ch;
  }
  return `${out}…`;
}

function titleFontSize(title: string) {
  const weighted = weightedLength(title);
  if (weighted <= 15) return 64;
  if (weighted <= 20) return 56;
  if (weighted <= 26) return 48;
  if (weighted <= 34) return 42;
  return 36;
}

// 「AI Slop」タグが付いた記事の OGP バリエーション。
// AHC074 参加記のように AI が主体になって書いた記事を、見た目でも判別できるようにする。
// 変更点は3つだけに留める: 枠線と下端ゲージバーを紫系に / カテゴリチップ自体を
// 「AI Slop」チップに差し替え（色使いは通常チップと同じく濃い文字＋薄い背景） /
// 右下キャラを寝そべりのニヤッ版に差し替え（大きさと配置は通常版と同じ）。
export const AI_SLOP_TAG = "AI Slop";

const AI_SLOP = {
  border: "#7C3AED",
  chip: { color: "#7C3AED", background: "#EDE9FE" },
  gauge: [
    { width: 330, color: "#7C3AED" },
    { width: 296, color: "#A78BFA" },
    { width: 249, color: "#6D28D9" },
    { width: 166, color: "#C4B5FD" },
    { width: 103, color: "#5B21B6" },
  ],
} as const;

export interface OgInput {
  title: string;
  description: string;
  date: Date;
  category: string;
  kind: OgKind;
  lang?: PostLocale;
  tags?: string[];
}

export async function renderOgPng(input: OgInput): Promise<Buffer> {
  const cacheKey = createHash("sha256")
    .update(JSON.stringify({
      template: OGP_TEMPLATE_VERSION,
      title: input.title,
      description: input.description,
      date: input.date.toISOString(),
      category: input.category,
      lang: input.lang ?? "ja",
      type: input.kind,
      tags: input.tags ?? [],
    }))
    .digest("hex");
  const cachePath = join(OGP_CACHE_DIR, `${cacheKey}.png`);
  try {
    return await readFile(cachePath);
  } catch {
    // A cache miss is expected on the first build or after inputs change.
  }

  const { fonts, characterSrc, characterAiSlopSrc } = await loadAssets();
  const chip = input.kind === "blog" ? COLORS.chipBlog : COLORS.chipArticle;
  const aiSlop = (input.tags ?? []).includes(AI_SLOP_TAG);
  const borderColor = aiSlop ? AI_SLOP.border : COLORS.border;
  const gauge = aiSlop ? AI_SLOP.gauge : COLORS.gauge;

  const tree = {
    type: "div",
    props: {
      style: {
        width: WIDTH,
        height: HEIGHT,
        backgroundColor: "#FFFFFF",
        position: "relative",
        display: "flex",
        fontFamily: "Noto Sans JP",
      },
      children: [
        {
          type: "div",
          props: {
            style: {
              position: "absolute",
              top: 28,
              left: 28,
              width: 1144,
              height: 574,
              borderWidth: 5,
              borderStyle: "solid",
              borderColor: borderColor,
            },
          },
        },
        {
          type: "div",
          props: {
            style: {
              position: "absolute",
              top: 128,
              left: 118,
              display: "flex",
              alignItems: "center",
              gap: 68,
            },
            children: [
              aiSlop
                ? {
                    // AI Slop 記事ではカテゴリチップ自体を「AI Slop」に差し替える
                    type: "div",
                    props: {
                      style: {
                        display: "flex",
                        backgroundColor: AI_SLOP.chip.background,
                        borderRadius: 12,
                        padding: "12px 26px",
                        fontSize: 44,
                        fontWeight: 700,
                        lineHeight: 1.2,
                        color: AI_SLOP.chip.color,
                      },
                      children: AI_SLOP_TAG,
                    },
                  }
                : {
                    type: "div",
                    props: {
                      style: {
                        display: "flex",
                        backgroundColor: chip.background,
                        borderRadius: 12,
                        padding: "12px 26px",
                        fontSize: 44,
                        fontWeight: 700,
                        lineHeight: 1.2,
                        color: chip.color,
                      },
                      children: input.category,
                    },
                  },
              {
                type: "div",
                props: {
                  style: { fontSize: 40, color: COLORS.date },
                  children: formatDate(input.date),
                },
              },
            ],
          },
        },
        {
          type: "div",
          props: {
            style: {
              position: "absolute",
              top: 0,
              left: 0,
              width: WIDTH,
              height: HEIGHT,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            },
            children: [
              {
                type: "div",
                props: {
                  style: {
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "flex-start",
                    width: 964,
                  },
                  children: [
                    {
                      type: "div",
                      props: {
                        style: {
                          width: "100%",
                          fontSize: titleFontSize(input.title),
                          fontWeight: 700,
                          lineHeight: 1.3,
                          color: COLORS.text,
                          lineClamp: 2,
                          wordBreak: "break-word",
                        },
                        children: truncateWeighted(input.title, 48),
                      },
                    },
                    {
                      type: "div",
                      props: {
                        style: {
                          fontSize: 30,
                          lineHeight: 1.4,
                          color: COLORS.description,
                          marginTop: 24,
                          // 右下のキャラ（左端 x=830）に文字が届かないよう幅を制限する
                          maxWidth: 720,
                          lineClamp: 3,
                        },
                        children: truncateWeighted(input.description, 72),
                      },
                    },
                  ],
                },
              },
            ],
          },
        },
        {
          type: "div",
          props: {
            style: {
              position: "absolute",
              left: 28,
              top: 560,
              width: 1144,
              height: 14,
              display: "flex",
              borderRadius: 7,
              overflow: "hidden",
            },
            children: gauge.map((seg) => ({
              type: "div",
              props: {
                style: {
                  width: seg.width,
                  height: 14,
                  backgroundColor: seg.color,
                },
              },
            })),
          },
        },
        aiSlop
          ? {
              type: "img",
              props: {
                src: characterAiSlopSrc,
                width: 340,
                height: 277,
                style: { position: "absolute", left: 820, top: 297 },
              },
            }
          : {
              type: "img",
              props: {
                src: characterSrc,
                width: 340,
                height: 277,
                style: { position: "absolute", left: 820, top: 297 },
              },
            },
      ],
    },
  };

  const svg = await satori(tree as any, {
    width: WIDTH,
    height: HEIGHT,
    fonts,
  });
  const png = new Resvg(svg, { fitTo: { mode: "width", value: WIDTH } })
    .render()
    .asPng();
  const output = Buffer.from(png);
  await mkdir(OGP_CACHE_DIR, { recursive: true });
  const temporaryPath = `${cachePath}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
  await writeFile(temporaryPath, output);
  await rename(temporaryPath, cachePath);
  return output;
}

export function ogImagePath(kind: OgKind, locale: PostLocale, slug: string) {
  return locale === "en" ? `/og/en/${kind}/${slug}.png` : `/og/${kind}/${slug}.png`;
}

export async function ogStaticPaths(kind: OgKind, locale: PostLocale) {
  const posts = (await getCollection(kind)).filter(isPublishedPost);
  return posts
    .filter((post) => isPostLocale(post, locale))
    .map((post) => ({
      params: { slug: getLocalizedSlugPath(post) },
      props: { post },
    }));
}

export async function ogResponse(post: CollectionEntry<OgKind>, kind: OgKind) {
  const png = await renderOgPng({
    title: post.data.title,
    description: post.data.description,
    date: post.data.date,
    category: post.data.category,
    kind,
    lang: post.filePath?.match(/\.en\.mdx?$/) ? "en" : "ja",
    tags: post.data.tags,
  });
  return new Response(new Uint8Array(png), {
    headers: { "Content-Type": "image/png" },
  });
}
