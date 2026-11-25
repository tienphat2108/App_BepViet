#!/usr/bin/env node
/*
 * Kiểm tra ký tự gạch ngang dài trong văn bản nguồn.
 * Quy tắc dự án: chỉ dùng dấu gạch nối ASCII '-' (U+002D), không dùng
 * en dash (U+2013), em dash (U+2014), figure dash (U+2012) hay horizontal bar (U+2015).
 * Dấu trừ toán học U+2212 không bị coi là gạch ngang nên được bỏ qua.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const SCAN_DIRS = ['src', 'scripts', 'public', 'docs', 'supabase', 'netlify'];
const ROOT_FILES = ['index.html', 'vite.config.ts', 'package.json', 'netlify.toml', 'README.md', '.env.example'];
const TEXT_EXT = new Set([
  '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs',
  '.css', '.html', '.htm', '.json', '.md', '.txt',
  '.sql', '.yml', '.yaml', '.toml', '.svg', '.webmanifest', '.xml',
]);
const IGNORED_DIRS = new Set(['node_modules', 'dist', '.git', '.aistudio', '.secrets']);

const BANNED = new Map([
  ['\u2012', 'U+2012 FIGURE DASH'],
  ['\u2013', 'U+2013 EN DASH'],
  ['\u2014', 'U+2014 EM DASH'],
  ['\u2015', 'U+2015 HORIZONTAL BAR'],
]);

function isTextFile(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (TEXT_EXT.has(ext)) return true;
  return path.basename(filePath) === '.env.example';
}

function walk(dir, out) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (IGNORED_DIRS.has(entry.name)) continue;
      walk(path.join(dir, entry.name), out);
    } else if (entry.isFile() && isTextFile(entry.name)) {
      out.push(path.join(dir, entry.name));
    }
  }
}

function collectFiles() {
  const files = [];
  for (const dir of SCAN_DIRS) walk(path.join(ROOT, dir), files);
  for (const name of ROOT_FILES) {
    const filePath = path.join(ROOT, name);
    if (fs.existsSync(filePath)) files.push(filePath);
  }
  return files;
}

function scanFile(filePath) {
  const text = fs.readFileSync(filePath, 'utf8');
  if (!/[\u2012\u2013\u2014\u2015]/.test(text)) return [];
  const findings = [];
  const lines = text.split(/\r?\n/);
  lines.forEach((line, index) => {
    for (let col = 0; col < line.length; col += 1) {
      const label = BANNED.get(line[col]);
      if (label) {
        findings.push({
          file: path.relative(ROOT, filePath),
          line: index + 1,
          column: col + 1,
          label,
        });
      }
    }
  });
  return findings;
}

const files = collectFiles();
const findings = files.flatMap(scanFile);

if (findings.length === 0) {
  console.log(`OK - không có gạch ngang dài trong ${files.length} tệp văn bản.`);
  process.exit(0);
}

console.error(`Tìm thấy ${findings.length} ký tự gạch ngang dài (chỉ được dùng '-' U+002D):`);
for (const f of findings) {
  console.error(`  ${f.file}:${f.line}:${f.column}  ${f.label}`);
}
process.exit(1);
