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
              ja: "黒猫がマウスカーソルを追いかける KuroPaw を公開",
              en: "Released KuroPaw, a black cat that follows your cursor",
            },
            description: {
              ja: "手を止めると、黒猫はデスクトップで丸くなって眠ります。Mac 版と Windows 試用版があります。",
              en: "When you stop moving the mouse, the cat curls up on your desktop for a nap. KuroPaw is available for Mac, with a preview for Windows.",
            },
            links: [github("KuroPaw")],
          },
          {
            title: {
              ja: "Mac 向けのパッケージマネージャー NixMug を公開",
              en: "Released NixMug, a package manager for Mac",
            },
            description: {
              ja: "Apple Silicon 搭載の Mac で、Nix を使って CLI ツールをインストールできます。アプリのバックアップや新しい Mac への環境移行にも対応しています。",
              en: "On Macs with Apple silicon, NixMug lets you install CLI tools with Nix, back up apps, and move your setup to a new Mac.",
            },
            links: [github("nixmug")],
          },
          {
            title: {
              ja: "Aeri（旧 ytm-rs）の画面描画と曲の並べ替えを改善",
              en: "Improved rendering and song sorting in Aeri (formerly ytm-rs)",
            },
            description: {
              ja: "アルバム画像のキャッシュを見直し、歌詞やコメントの表示を軽くしました。検索欄が空のときは曲名などの照合を省きました。",
              en: "I reworked the album art cache and sped up redraws of lyrics and comments. Sorting now skips text matching when the search box is empty.",
            },
            repo: "grapedjuice/aeri",
            pullRequests: [
              { number: 1085, title: "Background: reuse vertices when drawing the warp grid" },
              { number: 1083, title: "Song lists: sort faster with an empty search" },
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
              ja: "Mac の画面と音声を転送し、日本語入力やディスプレイの切り替えにも対応しました。",
              en: "Kagamina streams the Mac’s screen and audio, supports Japanese text input, and lets you switch between displays.",
            },
            links: [github("Kagamina")],
          },
          {
            title: {
              ja: "MacBook を閉じたまま使える keepawake を公開",
              en: "Released keepawake to prevent sleep when the MacBook lid is closed",
            },
            description: {
              ja: "Kagamina と組み合わせて使う常駐ツールです。Wi-Fi が切れるとスリープ防止を解除します。",
              en: "This utility runs in the background alongside Kagamina. It lets the Mac sleep again when Wi-Fi disconnects.",
            },
            links: [github("keepawake")],
          },
          {
            title: {
              ja: "NoCream のホームページで曜日の表記を修正",
              en: "Fixed weekday labels on the NoCream website",
            },
            description: {
              ja: "emoji diary の木曜から土曜までの見出しを直しました。",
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
              ja: "キーボードから検索を開けるようにし、記事の末尾に関連記事へのリンクを追加しました。",
              en: "I added a keyboard shortcut for search and links to related articles at the end of posts.",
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
              ja: "紙を重ねてバーコードを表示する問題に取り組みました。レーティングは 1696 から 1714 に上がりました。",
              en: "The challenge was to display barcodes by layering sheets of paper. My rating rose from 1696 to 1714.",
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
              ja: "blender-open-mcp の API 呼び出しを修正",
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
              ja: "OpenDots のエラー表示と実行時間の設定を改善",
              en: "Improved how OpenDots displays errors and handles time limits",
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
              ja: "ブログや技術記事を共有すると、プレビュー画像に記事のタイトルが表示されます。",
              en: "When you share a blog post or article, its title appears in the preview image.",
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
              ja: "E 問題で自作の幾何ライブラリが役に立ちました。ペナルティは全体で 1 回でした。",
              en: "My geometry library came in handy on problem E. I finished the contest with one penalty.",
            },
            links: [contestReport("abc-481")],
          },
          {
            title: {
              ja: "Mac での作業を補助する airctl と ime-hud を制作",
              en: "Built airctl and ime-hud for my Mac workflow",
            },
            description: {
              ja: "airctl は別のマシンのジョブを SSH 経由で管理する CLI です。ime-hud は現在の入力モードを画面に表示します。",
              en: "airctl is a CLI for managing jobs on another machine over SSH. ime-hud shows the current input mode on screen.",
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
              en: "I implemented tensor operations and automatic differentiation in Rust and included an example that classifies handwritten digits.",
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
              en: "Built Kagemusha to explore AI memory and reflection",
            },
            description: {
              ja: "過去の経験から得た印象が、その後の判断にどう影響するかを調べました。",
              en: "I explored how impressions from past experiences influence later decisions.",
            },
            links: [github("Kagemusha")],
          },
          {
            title: {
              ja: "Topcoder Marathon Match 166 に参加",
              en: "Competed in Topcoder Marathon Match 166",
            },
            description: {
              ja: "六角形のタイルを回して、盤面の外周にある指定の出口同士をつなぐ問題に取り組みました。",
              en: "I rotated hexagonal tiles to connect pairs of exits around the edge of the board.",
            },
            links: [contestReport("mm-166")],
          },
          {
            title: {
              ja: "AHC069 に参加",
              en: "Competed in AHC069",
            },
            description: {
              ja: "ピクニック客が公園に来るたびに、グループの人数に合う広さの芝生を割り当てる問題です。",
              en: "The challenge was to assign each picnic group a patch of lawn as it arrived at the park.",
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
              ja: "ユーザーごとの提出履歴から、取り組んだ問題の分野や難易度の分布を可視化しました。",
              en: "The app groups the problems in your submission history by topic and difficulty.",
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
              ja: "3 問を解きました。特に面白かったのは C 問題の「Corner Meeting」です。",
              en: "I solved three problems. My favorite was problem C, “Corner Meeting.”",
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
              ja: "対応する Rust の最小バージョンによって警告の出方が変わることを、設定の説明に追記しました。",
              en: "I documented how the minimum supported Rust version can affect which warnings Clippy emits.",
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
              en: "You can put tasks in order and track their dependencies from the terminal.",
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
              ja: "基数を指定して、整数を桁ごとに分けたり、各桁の和を求めたりできます。",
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
              ja: "Gurobi の実行状況を確認し、計算ログを Gemini で分析できます。",
              en: "You can monitor Gurobi runs and analyze solver logs with Gemini.",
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
              ja: "たとえば git を一度指定すれば、あとは status や commit だけで操作できます。",
              en: "Choose git once, then type status or commit without repeating git each time.",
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
              ja: "Rust で実装し、Gemini 2.5 Flash を使えるようにしました。",
              en: "I wrote it in Rust using Gemini 2.5 Flash.",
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
              ja: "仕組みを学ぶため、画像分類のコードをできるだけ一から書きました。",
              en: "To learn how it works, I wrote as much of the image classifier as I could from scratch.",
            },
            links: [github("Neural-Network-Rust")],
          },
          {
            title: {
              ja: "自作言語 Dusk のコンパイラを開発",
              en: "Developed a compiler for my own language, Dusk",
            },
            description: {
              ja: "変数の宣言や代入、四則演算を C で実装しました。",
              en: "I implemented variable declarations, assignments, and basic arithmetic in C.",
            },
            links: [github("Dusk")],
          },
          {
            title: {
              ja: "ToDo アプリ MoreEasierToDo を制作",
              en: "Built MoreEasierToDo, a to-do app",
            },
            description: {
              ja: "htmx と Hono を使ったシンプルな Web アプリです。",
              en: "This simple web app uses htmx and Hono.",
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
              ja: "データ構造とアルゴリズムの解説サイト Structure4b を制作",
              en: "Created Structure4b, a guide to data structures and algorithms",
            },
            description: {
              ja: "配列の要素がメモリにどう並ぶかを、図と C 言語のコードで説明しています。",
              en: "I used a diagram and C examples to show how array elements are laid out in memory.",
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
              ja: "Alt + T を押すと、DeepL で日本語に翻訳できます。",
              en: "Press Alt + T to translate the selection into Japanese with DeepL.",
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
              ja: "ターミナルでソートの過程を一段階ずつ追える Rust 製のツールです。",
              en: "This Rust tool lets you step through a sort in the terminal.",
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
              ja: "競プロの参加記や技術記事、日々の出来事を書き残しています。",
              en: "I write contest reports, technical articles, and notes about everyday life here.",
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
              ja: "RGB の値を指定して色を調整できる RGBMixer などを Python で実装しました。",
              en: "The collection includes RGBMixer, a Python tool for adjusting colors by their RGB values.",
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
              ja: "AtCoder のアルゴリズムとヒューリスティックの両部門に参加しています。",
              en: "I compete in both algorithm and heuristic contests on AtCoder.",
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
