import type { Locale } from "./locales";

type Translation = Record<Locale, string>;

interface WorkLink {
  label: string | Translation;
  href: string;
}

type WorkItem = {
  title: Translation;
  description: Translation;
} & (
  | { links: WorkLink[] }
  | { repo: string; pullRequests: { number: number; title: string | Translation }[] }
);

interface WorkYear {
  year: number;
  months: { month: number; items: WorkItem[] }[];
}

export const worksContent = {
  ja: {
    title: "Works",
    description: "個人開発、OSSへの貢献、競技プログラミングの記録を年別にまとめています。",
    lead: "個人開発やOSSへの貢献、競技プログラミングの記録です。未完成のものも載せています。",
    dateNote: "制作時期が分からないものは、GitHub にリポジトリを作成した月に載せています。",
    prNote: "外部プロジェクトへのPRは、マージされたものを提出月ごとにまとめています。",
    tocLabel: "年別の目次",
  },
  en: {
    title: "Works",
    description: "A timeline of my personal projects, open source contributions, and competitive programming activities.",
    lead: "A timeline of my projects, open source contributions, and programming contests. Some projects are unfinished.",
    dateNote: "If the start date is unclear, I use the month I created the GitHub repository.",
    prNote: "I list merged pull requests to other projects by the month I submitted them.",
    tocLabel: "Browse by year",
  },
};

function github(repo: string, label = "GitHub"): WorkLink {
  return { label, href: `https://github.com/Twil3akine/${repo}` };
}

function contestReport(slug: string): WorkLink {
  return { label: { ja: "参加記", en: "Contest report" }, href: `/article/${slug}/` };
}

export const worksTimeline: WorkYear[] = [
  {
    year: 2026,
    months: [
      {
        month: 12,
        items: [
          {
            title: {
              ja: "ytm-rs の画像描画や再生画面を改善",
              en: "Improved image rendering and playback in ytm-rs",
            },
            description: {
              ja: "アルバム画像のキャッシュを見直し、歌詞やコメントを表示するときの処理を軽くしました。",
              en: "I reworked the album art cache and reduced the work needed to redraw lyrics and comments.",
            },
            repo: "grapedjuice/ytm-rs",
            pullRequests: [
              { number: 1073, title: "Artist pages: build the play queue only when needed" },
              { number: 1072, title: "Comments: avoid copying whole threads on every redraw" },
              { number: 1026, title: "Command palette: speed up redraws in large libraries" },
              { number: 1025, title: "Lyrics: allocate less often as words light up" },
              { number: 972, title: "Mini player: speed up Add to playlist in large libraries" },
              { number: 908, title: "Playback: reduce unused spectrum work and repaint overhead" },
              { number: 907, title: "Album art: improve cover crops and blur quality" },
              { number: 847, title: "Images: downscale song-cover artwork with size-keyed texture cache" },
              { number: 737, title: "Images: track GPU texture cache size incrementally and reclaim stale thumbnails" },
              { number: 690, title: "Settings: Open settings with Ctrl+," },
              { number: 689, title: "macOS: Size Dock icons to match neighboring apps" },
            ],
          },
          {
            title: {
              ja: "iPhone から Mac を操作する Kagamina を制作",
              en: "Built Kagamina to control a Mac from an iPhone",
            },
            description: {
              ja: "Mac の画面と音声を iPhone に送り、日本語入力や複数画面の切り替えにも対応しました。",
              en: "Kagamina streams the Mac’s screen and audio to an iPhone. It supports Japanese text input and switching between displays.",
            },
            links: [github("Kagamina")],
          },
          {
            title: {
              ja: "MacBook を閉じたまま使える keepawake を公開",
              en: "Released keepawake to keep a MacBook awake with the lid closed",
            },
            description: {
              ja: "Kagamina と組み合わせて使う常駐ツールです。Wi-Fi が切れると自動で停止します。",
              en: "I use this utility alongside Kagamina. It stops keeping the Mac awake when Wi-Fi disconnects.",
            },
            links: [github("keepawake")],
          },
          {
            title: {
              ja: "NoCream のホームページで曜日の表記を修正",
              en: "Fixed weekday labels on the NoCream website",
            },
            description: {
              ja: "emoji diary で木曜から土曜の見出しが正しい曜日を示すように直しました。",
              en: "I corrected the Thursday, Friday, and Saturday headings in the emoji diary.",
            },
            links: [
              { label: "NoCream-jp/homepage #30", href: "https://github.com/NoCream-jp/homepage/pull/30" },
            ],
          },
          {
            title: {
              ja: "MyLogs にコメント欄、拍手、サイト内検索を追加",
              en: "Added comments, claps, and search to MyLogs",
            },
            description: {
              ja: "感想を残せるようにし、キーワード検索や関連記事から次に読む記事を探せるようにしました。",
              en: "Readers can now leave feedback and find their next post through keyword search or related articles.",
            },
            links: [{ label: { ja: "改修記", en: "Site update" }, href: "/blog/20261202/" }],
          },
          {
            title: {
              ja: "Raspberry Pi で動く go-radio を制作",
              en: "Built go-radio for the Raspberry Pi",
            },
            description: {
              ja: "MP3 をラジオのように配信する小さなサーバーを Go で作りました。",
              en: "I wrote a small server in Go that streams MP3s like a radio station.",
            },
            links: [github("go-radio")],
          },
        ],
      },
      {
        month: 11,
        items: [
          {
            title: {
              ja: "AHC074 の With AI 部門で 787 人中 201 位",
              en: "Placed 201st out of 787 in the AHC074 With AI division",
            },
            description: {
              ja: "AI と一緒にバーコードを表示する問題に取り組み、レーティングが 1696 から 1714 に上がりました。",
              en: "I worked with AI on a barcode display problem. My rating rose from 1696 to 1714.",
            },
            links: [
              contestReport("ahc-074"),
              { label: { ja: "成績表", en: "Results" }, href: "https://atcoder.jp/users/Twil3/history/share/ahc074" },
            ],
          },
        ],
      },
      {
        month: 10,
        items: [
          {
            title: {
              ja: "blender-open-mcp の処理を修正",
              en: "Fixed API calls in blender-open-mcp",
            },
            description: {
              ja: "アドオンが Blender の API をメインスレッドから呼び出すように変更しました。",
              en: "I changed the add-on to call Blender’s API on the main thread.",
            },
            links: [
              { label: "dhakalnirajan/blender-open-mcp #25", href: "https://github.com/dhakalnirajan/blender-open-mcp/pull/25" },
            ],
          },
          {
            title: {
              ja: "OpenDots のエラー表示や実行時間の設定を改善",
              en: "Improved error handling and timeouts in OpenDots",
            },
            description: {
              ja: "解決済みのエラーが会話履歴に残る問題を修正し、実行時間の上限を設定できるようにしました。",
              en: "I fixed a bug that left resolved errors in chat history and made the time limit for runs configurable.",
            },
            repo: "CopilotKit/OpenDots",
            pullRequests: [
              { number: 155, title: "fix: recover interrupted approval-gated MCP actions" },
              { number: 106, title: "fix: clear recovered run errors during conversation replay" },
              { number: 105, title: "fix: distinguish scheduled turns and neutralize task activity logs" },
              { number: 101, title: "fix: make agent run timeout configurable" },
              { number: 33, title: "fix: prevent computer permission checkboxes from stretching" },
            ],
          },
          {
            title: {
              ja: "MyLogs の記事ごとに OGP 画像を自動生成",
              en: "Automated social preview images for MyLogs",
            },
            description: {
              ja: "ブログや技術記事を共有したときに、タイトルが画像で伝わるようにしました。",
              en: "I set up image generation so that shared blog posts and articles show their titles in the preview.",
            },
            links: [{ label: { ja: "制作記", en: "Development notes" }, href: "/blog/20261029/" }],
          },
          {
            title: {
              ja: "少人数で予定を共有する「うちわカレンダー」を制作",
              en: "Built Uchiwa Calendar for small groups",
            },
            description: {
              ja: "URL を共有するだけで、メンバーの終日予定を色別に見られるようにしました。",
              en: "Sharing a link lets everyone see the group’s all-day events, with a different color for each member.",
            },
            links: [github("uchiwa-calendar")],
          },
          {
            title: {
              ja: "ABC481 で A〜E の 5 問を正解",
              en: "Solved problems A through E in ABC481",
            },
            description: {
              ja: "以前から整備していた幾何ライブラリが役に立ち、1 ペナルティで 5 問を解きました。",
              en: "I put my geometry library to use and solved five problems with one penalty.",
            },
            links: [contestReport("abc-481")],
          },
          {
            title: {
              ja: "Mac での作業を補助する airctl と ime-hud を制作",
              en: "Built airctl and ime-hud for my Mac workflow",
            },
            description: {
              ja: "別のマシンで動かす処理を SSH 経由で管理する CLI と、入力モードを画面に表示するツールです。",
              en: "I use airctl to manage jobs on another machine over SSH and ime-hud to see the current input mode.",
            },
            links: [github("airctl", "airctl"), github("ime-hud", "ime-hud")],
          },
        ],
      },
      {
        month: 9,
        items: [
          {
            title: {
              ja: "深層学習ライブラリ Rustorch を開発",
              en: "Developed Rustorch, a deep learning library",
            },
            description: {
              ja: "Rust でテンソル演算と自動微分を実装し、手書き数字の分類を試せるようにしました。",
              en: "I implemented tensor operations and automatic differentiation in Rust and used handwritten digit classification as a test case.",
            },
            links: [github("Rustorch")],
          },
          {
            title: {
              ja: "メモを自動保存する QMem を制作",
              en: "Built QMem, a notepad that saves automatically",
            },
            description: {
              ja: "開いてすぐ書けるデスクトップメモ帳です。Tauri と SQLite を使っています。",
              en: "QMem is a desktop app for jotting things down right away. I built it with Tauri and SQLite.",
            },
            links: [
              { label: { ja: "アプリ", en: "App" }, href: "https://qmem.pages.dev/" },
              github("QMem"),
              { label: { ja: "ブログ", en: "Blog" }, href: "/blog/20260909/" },
            ],
          },
        ],
      },
      {
        month: 8,
        items: [
          {
            title: {
              ja: "AI の記憶と振り返りを試す Kagemusha を制作",
              en: "Built Kagemusha to explore how AI remembers past experiences",
            },
            description: {
              ja: "過去の経験から得た印象が、後の判断にどのように影響するかを試す実験です。",
              en: "I tested how impressions formed from past experiences might influence later decisions.",
            },
            links: [github("Kagemusha")],
          },
          {
            title: {
              ja: "Topcoder Marathon Match 166 に参加",
              en: "Competed in Topcoder Marathon Match 166",
            },
            description: {
              ja: "六角形のタイルを回して経路を作る問題に取り組み、試した工夫を参加記にまとめました。",
              en: "The challenge was to rotate hexagonal tiles to form paths. I wrote up the approaches I tried.",
            },
            links: [contestReport("mm-166")],
          },
          {
            title: {
              ja: "AHC069 に参加",
              en: "Competed in AHC069",
            },
            description: {
              ja: "公園にピクニック客を配置する問題に取り組み、試した方法と結果を参加記にまとめました。",
              en: "I wrote about how I assigned picnic groups to spaces in a park and how the different approaches performed.",
            },
            links: [contestReport("ahc-069")],
          },
        ],
      },
      {
        month: 7,
        items: [
          {
            title: {
              ja: "AtCoder Experience Map を制作",
              en: "Built AtCoder Experience Map",
            },
            description: {
              ja: "提出履歴から、これまでに取り組んだ問題の分野や難易度の分布を可視化しました。",
              en: "I used submission histories to visualize the topics and difficulty levels of problems each user had tried.",
            },
            links: [github("Atcoder-Experience-Map")],
          },
          {
            title: {
              ja: "Codeforces の Div. 1 + Div. 2 に初参加",
              en: "Entered my first Codeforces Div. 1 + Div. 2 round",
            },
            description: {
              ja: "Round 1110 で A、B の 2 問を解きました。",
              en: "I solved problems A and B in Round 1110.",
            },
            links: [contestReport("cf-1110")],
          },
          {
            title: {
              ja: "ARC に初めて Rated で参加",
              en: "Entered my first rated AtCoder Regular Contest",
            },
            description: {
              ja: "ARC224 で A、B、C、E の 4 問を解きました。",
              en: "I solved problems A, B, C, and E in ARC224.",
            },
            links: [contestReport("arc-224")],
          },
          {
            title: {
              ja: "Repovive Starter Round 4 に参加",
              en: "Competed in Repovive Starter Round 4",
            },
            description: {
              ja: "3 問を解き、特に面白かった C 問題を含めて考察をまとめました。",
              en: "I solved three problems and wrote up my reasoning. Problem C was my favorite.",
            },
            links: [contestReport("rp-sr4")],
          },
          {
            title: {
              ja: "AtCoder のアルゴリズム部門で緑に到達",
              en: "Reached green in AtCoder Algorithm",
            },
            description: {
              ja: "ABC465 で早い段階に 4 問を解き、初めて水色のパフォーマンスを出しました。",
              en: "I solved four problems early in ABC465 and earned my first cyan performance rating.",
            },
            links: [contestReport("abc-465")],
          },
          {
            title: {
              ja: "チーム WaSanBon で ICPC 国内予選に参加",
              en: "Entered the ICPC domestic qualifiers with team WaSanBon",
            },
            description: {
              ja: "チーム全体の相談役を務め、C・E 問題の考察を担当しました。結果は A・B の 2 完でした。",
              en: "I coordinated our discussions and worked on problems C and E. We solved A and B.",
            },
            links: [contestReport("icpc2026")],
          },
          {
            title: {
              ja: "MyLogs のデザインを約 1 年半ぶりに一新",
              en: "Redesigned MyLogs for the first time in about 18 months",
            },
            description: {
              ja: "自作テーマをもとに、記事を読みやすいシンプルなレイアウトに変えました。",
              en: "I used my own theme to give articles a simpler, easier-to-read layout.",
            },
            links: [
              { label: { ja: "改修記", en: "Site update" }, href: "/blog/20260701/" },
              github("MyLogs"),
            ],
          },
        ],
      },
      {
        month: 5,
        items: [
          {
            title: {
              ja: "Rust Clippy のドキュメントを改善",
              en: "Updated the Rust Clippy documentation",
            },
            description: {
              ja: "サポートする Rust の最小バージョンによって、警告の出方が変わることを設定の説明に追記しました。",
              en: "I explained how the minimum supported Rust version can affect which warnings Clippy emits.",
            },
            links: [
              { label: "rust-lang/rust-clippy #17035", href: "https://github.com/rust-lang/rust-clippy/pull/17035" },
            ],
          },
        ],
      },
      {
        month: 4,
        items: [
          {
            title: {
              ja: "git の打ち間違いに反応する gut-cli を制作",
              en: "Built gut-cli for mistyped git commands",
            },
            description: {
              ja: "git と打つつもりで gut と入力すると、ガチョウがひと言返す Rust 製の CLI です。",
              en: "Type gut instead of git and a goose has something to say. I wrote the CLI in Rust.",
            },
            links: [
              { label: "crates.io", href: "https://crates.io/crates/gut-cli" },
              github("gut-cli"),
            ],
          },
          {
            title: {
              ja: "WCPC のオンラインジャッジ MikanJudge を開発",
              en: "Developed MikanJudge, WCPC’s online judge",
            },
            description: {
              ja: "複数の言語に対応し、テストケースごとの実行結果を確認できる Rust 製の採点システムです。",
              en: "This Rust-based judge runs submissions in several languages and shows the result of each test case.",
            },
            links: [github("Mikan-Judge")],
          },
        ],
      },
      {
        month: 3,
        items: [
          {
            title: {
              ja: "ブログやドキュメント向けの Ravin Theme を制作",
              en: "Created Ravin Theme for blogs and documentation",
            },
            description: {
              ja: "Astro と Svelte で、MDX 用のコンポーネントや検索、ダークモードをひと通りそろえました。",
              en: "I used Astro and Svelte to build a theme with MDX components, search, and dark mode.",
            },
            links: [
              { label: { ja: "テーマ", en: "Theme" }, href: "https://ravin-theme.pages.dev/" },
              github("Ravin"),
            ],
          },
        ],
      },
      {
        month: 1,
        items: [
          {
            title: {
              ja: "タスクを管理する sakd を制作",
              en: "Built sakd for task management",
            },
            description: {
              ja: "作業の順番やタスク同士の依存関係をターミナル上で整理できるようにしました。",
              en: "I made a terminal tool for managing task order and dependencies.",
            },
            links: [
              { label: "crates.io", href: "https://crates.io/crates/sakd" },
              github("sakd"),
            ],
          },
          {
            title: {
              ja: "競プロ向けの Rust クレート keta を制作",
              en: "Wrote keta, a Rust crate for competitive programming",
            },
            description: {
              ja: "整数の桁の分解や桁和の計算を、基数を指定して扱えるようにしました。",
              en: "The crate splits integers into digits and computes digit sums in a base of your choice.",
            },
            links: [github("keta")],
          },
        ],
      },
    ],
  },
  {
    year: 2025,
    months: [
      {
        month: 12,
        items: [
          {
            title: {
              ja: "数理最適化の計算を管理する GurobiLab Desktop を開発",
              en: "Developed GurobiLab Desktop for optimization runs",
            },
            description: {
              ja: "Gurobi の実行状況を確認し、計算ログを Gemini で分析できるデスクトップアプリです。",
              en: "The app monitors Gurobi runs and lets me analyze solver logs with Gemini.",
            },
            links: [github("GurobiLab-Desktop")],
          },
        ],
      },
      {
        month: 11,
        items: [
          {
            title: {
              ja: "CLI を対話形式で使える With を制作",
              en: "Built With to run commands interactively",
            },
            description: {
              ja: "git などのコマンド名を毎回打ち直さずに、続けて操作できるようにしました。",
              en: "With lets me run a series of commands without retyping the program name, such as git, each time.",
            },
            links: [github("with")],
          },
        ],
      },
      {
        month: 9,
        items: [
          {
            title: {
              ja: "ターミナルで Gemini と会話できるツールを制作",
              en: "Built a terminal chat client for Gemini",
            },
            description: {
              ja: "Rust から Gemini 2.5 Flash を呼び出し、ターミナルでやり取りできるようにしました。",
              en: "I wrote a Rust client to chat with Gemini 2.5 Flash from the terminal.",
            },
            links: [github("Gemini-Terminal-Chat")],
          },
        ],
      },
      {
        month: 8,
        items: [
          {
            title: {
              ja: "AtCoder Random Picker の開発を開始",
              en: "Started developing AtCoder Random Picker",
            },
            description: {
              ja: "難易度の範囲を指定すると、練習用の問題をランダムに選んでくれるサービスです。",
              en: "The service picks a random practice problem from a difficulty range you choose.",
            },
            links: [
              { label: { ja: "サービス", en: "Website" }, href: "https://rp.twil3akine.org/" },
              github("atcoder-random-picker"),
            ],
          },
        ],
      },
      {
        month: 6,
        items: [
          {
            title: {
              ja: "Rust でニューラルネットワークの実装に挑戦",
              en: "Tried building a neural network in Rust",
            },
            description: {
              ja: "仕組みを学ぶため、できるだけ一から実装することにしました。",
              en: "I decided to implement as much as I could from scratch to understand how neural networks work.",
            },
            links: [github("Neural-Network-Rust")],
          },
          {
            title: {
              ja: "自作言語 Dusk のコンパイラを開発",
              en: "Developed a compiler for my own language, Dusk",
            },
            description: {
              ja: "C でコンパイラを作り、変数の宣言や代入、四則演算を扱えるようにしました。",
              en: "I wrote the compiler in C and added support for variable declarations, assignments, and basic arithmetic.",
            },
            links: [github("Dusk")],
          },
          {
            title: {
              ja: "シンプルな ToDo アプリを制作",
              en: "Built a simple to-do app",
            },
            description: {
              ja: "日々のタスクを管理する Web アプリ MoreEasierToDo を作りました。",
              en: "I made MoreEasierToDo, a web app for keeping track of everyday tasks.",
            },
            links: [github("MoreEasierToDo")],
          },
        ],
      },
      {
        month: 5,
        items: [
          {
            title: {
              ja: "キーボードでブラウザを操作する KeyLaunch を制作",
              en: "Built KeyLaunch for keyboard-driven browsing",
            },
            description: {
              ja: "H・J・K・L キーでポインタを動かせる Chrome 拡張機能です。",
              en: "The Chrome extension lets you move a pointer with the H, J, K, and L keys.",
            },
            links: [github("KeyLaunch")],
          },
        ],
      },
      {
        month: 4,
        items: [
          {
            title: {
              ja: "データ構造とアルゴリズムの解説サイトを制作",
              en: "Created a site about data structures and algorithms",
            },
            description: {
              ja: "C 言語で学ぶための解説を Structure4b にまとめました。",
              en: "I put together Structure4b, a collection of explanations for people learning with C.",
            },
            links: [github("Structure4b")],
          },
        ],
      },
    ],
  },
  {
    year: 2024,
    months: [
      {
        month: 12,
        items: [
          {
            title: {
              ja: "和歌山大学競技プログラミングサークル WCPC が活動を開始",
              en: "WCPC, Wakayama University’s competitive programming club, launched",
            },
            description: {
              ja: "現在は代表を務め、メンバーと一緒に AtCoder やオンサイトコンテストに参加しています。",
              en: "I now lead the club and compete with other members in AtCoder and on-site contests.",
            },
            links: [{ label: "WCPC", href: "https://wcpc.pages.dev/" }],
          },
          {
            title: {
              ja: "選択した文章を翻訳する Smart-Translate を制作",
              en: "Built Smart-Translate for selected text",
            },
            description: {
              ja: "文章を選んで Alt + T を押すと、DeepL で翻訳できるようにしました。",
              en: "I added a shortcut to translate selected text with DeepL by pressing Alt + T.",
            },
            links: [github("Smart-Translate")],
          },
        ],
      },
      {
        month: 11,
        items: [
          {
            title: {
              ja: "smart-memo のログイン画面やダッシュボードを制作",
              en: "Built the login screen and dashboard for smart-memo",
            },
            description: {
              ja: "ダークモードの配色を調整し、メモが増えると背景が途中で切れる問題を修正しました。",
              en: "I adjusted the dark mode colors and fixed a background that cut off when the list of notes grew too long.",
            },
            repo: "manabeai/smart-memo",
            pullRequests: [
              {
                number: 64,
                title: {
                  ja: "ダークモード時にカードの色が変わる & カードにホバーアクション(拡大、透明度)を追加",
                  en: "Change card colors in dark mode and add scale and opacity effects on hover",
                },
              },
              { number: 59, title: "Feature/loggin page" },
              { number: 57, title: "Feature/modefied components" },
              { number: 55, title: "Feature/dashboard design" },
              { number: 52, title: "expand dashboard's background-color range" },
              { number: 39, title: "Feature/change placement" },
            ],
          },
          {
            title: {
              ja: "アルゴリズムを可視化する AlgoViz を制作",
              en: "Built AlgoViz to visualize algorithms",
            },
            description: {
              ja: "ターミナル上でアルゴリズムの動きを見られるツールを Rust で作りました。",
              en: "I wrote a Rust tool that shows how algorithms work in the terminal.",
            },
            links: [github("AlgoViz")],
          },
        ],
      },
      {
        month: 10,
        items: [
          {
            title: {
              ja: "個人サイト MyLogs を開設",
              en: "Launched MyLogs, my personal website",
            },
            description: {
              ja: "競プロの参加記や技術記事、日々の出来事を書き残す場所を作りました。",
              en: "I wanted a place to keep contest reports, technical articles, and notes about everyday life.",
            },
            links: [github("MyLogs"), { label: { ja: "ブログ", en: "Blog" }, href: "/blog/" }],
          },
        ],
      },
      {
        month: 9,
        items: [
          {
            title: {
              ja: "競技プログラミング用のライブラリを整備",
              en: "Organized my competitive programming library",
            },
            description: {
              ja: "AtCoder で使うコードを Rust で書き、AtCoder-Algo にまとめました。",
              en: "I collected the Rust code I use on AtCoder in the AtCoder-Algo repository.",
            },
            links: [github("AtCoder-Algo")],
          },
        ],
      },
      {
        month: 8,
        items: [
          {
            title: {
              ja: "色作りを助ける Painter-Tools を制作",
              en: "Built Painter-Tools for working with colors",
            },
            description: {
              ja: "RGB の値を指定して色を作る RGBMixer などを Python で作りました。",
              en: "I wrote a set of Python tools including RGBMixer, which lets you create colors by setting their RGB values.",
            },
            links: [github("Painter-Tools")],
          },
        ],
      },
      {
        month: 4,
        items: [
          {
            title: {
              ja: "競技プログラミングを開始",
              en: "Started competitive programming",
            },
            description: {
              ja: "4月から、AtCoder のアルゴリズムとヒューリスティックの両部門に参加しています。",
              en: "In April, I started entering both algorithm and heuristic contests on AtCoder.",
            },
            links: [
              { label: "AtCoder", href: "https://atcoder.jp/users/twil3" },
              { label: "Heuristic", href: "https://atcoder.jp/users/twil3?contestType=heuristic" },
              { label: { ja: "プロフィール", en: "Profile" }, href: "/profile/" },
            ],
          },
        ],
      },
    ],
  },
];
