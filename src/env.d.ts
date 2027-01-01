/// <reference path="../.astro/types.d.ts" />

declare namespace App {
  interface Locals {
    markdownToc?: {
      headings: import("./lib/content").MarkdownHeading[];
      lang: "ja" | "en";
    };
  }
}
