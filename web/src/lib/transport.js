import { PRODUCT_BRAND } from "../../../shared/identity.js";
export const templates = {
  mcnp: `${PRODUCT_BRAND} photon transport - water sphere\nc Editable teaching input; verify with your installed MCNP version\n1 1 -1.0 -1 imp:p=1\n2 0 1 imp:p=0\n\n1 so 10\n\nmode p\nm1 1000 2 8000 1\nsdef par=p erg=0.662 pos=0 0 0\nf4:p 1\nnps 10000\n`,
  phits: `[ Title ]\n${PRODUCT_BRAND} transport input\n\n[ Parameters ]\n icntl = 0\n maxcas = 1000\n maxbch = 10\n\n[ Source ]\n$ Define the source for the actual problem using the PHITS manual.\n\n[ Material ]\n mat[1] H 2 O 1\n\n[ Surface ]\n 1 so 10\n\n[ Cell ]\n 1 1 -1.0 -1\n 2 -1 1\n\n[ T-Track ]\n$ Define mesh, energy bins and output file for the actual tally.\n`,
};
export function inspectDeck(text, engine) {
  const lines = text.replace(/\r/g, "").split("\n"),
    issues = [],
    outline = [];
  if (!text.trim()) issues.push({ line: 1, message: "输入卡为空" });
  lines.forEach((line, i) => {
    if (/[^\x00-\x7f]/.test(line) && !/^\s*(?:\$|[cC]\s)/.test(line))
      issues.push({
        line: i + 1,
        message: "包含非 ASCII 字符，请确认目标程序编码",
      });
    if (/\b(?:NaN|Infinity)\b/.test(line))
      issues.push({ line: i + 1, message: "发现无效数值" });
    if (engine === "phits") {
      const m = line.match(/^\s*\[\s*([^\]]+)\s*\]/);
      if (m) outline.push({ line: i + 1, label: m[1].trim() });
    } else if (/^(?:mode|sdef|m\d+|f\d+|nps)\b/i.test(line))
      outline.push({ line: i + 1, label: line.split(/\s/)[0].toUpperCase() });
  });
  if (engine === "phits") {
    for (const name of ["Source", "Surface", "Cell"])
      if (!outline.some((s) => s.label.toLowerCase() === name.toLowerCase()))
        issues.push({ line: 1, message: "缺少 [" + name + "] 节" });
    const source = text.match(/\[\s*source\s*\]([\s\S]*?)(?=\[|$)/i)?.[1] || "";
    if (!/^\s*(?:s-type|proj)\s*=/im.test(source))
      issues.push({ line: 1, message: "源项尚未完整定义" });
  } else {
    if (!/^mode\s+/im.test(text))
      issues.push({ line: 1, message: "缺少 MODE 卡" });
    if (!/^sdef\s+/im.test(text))
      issues.push({
        line: 1,
        message: "未发现 SDEF 源项，请核对是否使用其他合法源定义",
      });
    if (!/^nps\s+\d+/im.test(text))
      issues.push({ line: 1, message: "未发现有效 NPS 历史数" });
  }
  return { lines: lines.length, outline, issues };
}
