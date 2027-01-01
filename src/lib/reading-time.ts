type ReadingLanguage = "ja" | "en";

function stripTopLevelMdxDeclarations(body: string): string {
  const lines = body.split("\n");
  let index = 0;

  if (lines[index]?.trim() === "---") {
    index += 1;
    while (index < lines.length && lines[index]?.trim() !== "---") index += 1;
    if (index < lines.length) index += 1;
  }

  while (index < lines.length) {
    if (!lines[index]?.trim()) {
      index += 1;
      continue;
    }

    if (!/^\s*(?:import|export)\b/.test(lines[index] ?? "")) break;

    const declarationStart = index;
    let nesting = 0;
    while (index < lines.length) {
      const line = lines[index] ?? "";
      index += 1;
      nesting += (line.match(/[([{]/g) ?? []).length - (line.match(/[)\]}]/g) ?? []).length;
      if (
        line.includes(";") ||
        (/^\s*import\b/.test(lines[declarationStart] ?? "") && /from\s+["'][^"']+["']\s*$/.test(line)) ||
        (/^\s*export\b/.test(lines[declarationStart] ?? "") && nesting <= 0 && !/[=,([{]\s*$/.test(line.trim()))
      ) {
        break;
      }
    }
  }

  return lines.slice(index).join("\n");
}

function stripMarkup(text: string): string {
  return text
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/\$\$?([\s\S]*?)\$\$?/g, "$1")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/!?\[([^\]]*)\]\[[^\]]*\]/g, "$1")
    .replace(/<[^>]*>/g, " ")
    .replace(/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/gm, " ")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^\s{0,3}>\s?/gm, "")
    .replace(/^\s{0,3}(?:[-+*]|\d+[.)])\s+/gm, "")
    .replace(/(^|\s)\|?(?:[-:]{3,})\|?(?=\s|$)/gm, "$1 ")
    .replace(/[\\*_`~]/g, "")
    .replace(/\bhttps?:\/\/\S+/g, " ");
}

function countUnits(text: string, lang: ReadingLanguage): number {
  const cleaned = stripMarkup(text);
  if (lang === "ja") {
    return [...cleaned].filter((character) => !/\s/.test(character)).length;
  }

  const cjkPattern = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu;
  const cjkCharacters = (cleaned.match(cjkPattern) ?? []).length;
  const words = cleaned.replace(cjkPattern, " ").trim().match(/\S+/g)?.length ?? 0;
  return words + cjkCharacters / 2;
}

export function estimateReadingMinutes(body: string | undefined, lang: "ja" | "en"): number {
  if (!body) return 1;

  const source = stripTopLevelMdxDeclarations(body);
  const lines = source.split("\n");
  let prose = "";
  let code = "";
  let fence: { character: string; length: number } | undefined;

  for (const line of lines) {
    const fenceMatch = line.match(/^ {0,3}(`{3,}|~{3,})/);
    if (!fence && fenceMatch) {
      fence = { character: fenceMatch[1]![0]!, length: fenceMatch[1]!.length };
      continue;
    }
    if (fence) {
      if (new RegExp(`^ {0,3}${fence.character}{${fence.length},}\\s*$`).test(line)) {
        fence = undefined;
      } else {
        code += `${line}\n`;
      }
      continue;
    }
    prose += `${line}\n`;
  }

  const rate = lang === "ja" ? 500 : 200;
  const weightedUnits = countUnits(prose, lang) + countUnits(code, lang) * 0.5;
  return Math.max(1, Math.round(weightedUnits / rate));
}

export function formatReadingTime(minutes: number, lang: "ja" | "en"): string {
  return lang === "ja" ? `約${minutes}分` : `${minutes} min read`;
}
