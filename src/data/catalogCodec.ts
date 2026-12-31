import type { Ingredient, Recipe } from '../types/index.ts';

// Use only code points absent from the source, so punctuation and Unicode round-trip.
function packText(lines: string[], limit: number) {
  const words = /[\p{L}]+ /gu;
  const counts = new Map<string, number>();
  const used = new Set(lines.join(''));
  for (const line of lines) {
    for (const word of line.match(words) ?? []) counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  const codes = new Map<string, string>();
  const dictionary: string[] = [];
  for (const [word, count] of [...counts].sort((a, b) => b[1] - a[1])) {
    if (count < 4) break;
    while (dictionary.length < limit && used.has(String.fromCharCode(128 + dictionary.length))) dictionary.push('');
    if (dictionary.length === limit) break;
    codes.set(word, String.fromCharCode(128 + dictionary.length));
    dictionary.push(word);
  }
  return { dictionary, lines: lines.map(line => line.replace(words, word => codes.get(word) ?? word)) };
}

function expandText({ dictionary, lines }: ReturnType<typeof packText>, i: number) {
  return lines[i].replace(/[\u0080-\u047f]/g, ch => dictionary[ch.charCodeAt(0) - 128] || ch);
}

// Share repeated text, never mutable ingredients or steps, across dishes.
export function packCatalog(batch: Recipe[]) {
  const ingredients: Omit<Ingredient, 'amount' | 'unit'>[] = [];
  const ids = new Map<string, number>();
  const amounts: string[] = [];
  const units: string[] = [];
  const vi: string[] = [];
  const en: string[] = [];
  const rows = batch.map(({ title, titleEn, description, descriptionEn, ingredients: items, steps, ...rest }) => ({
    ...rest,
    ingredients: items.map(({ amount, unit, ...item }) => {
      amounts.push(amount);
      units.push(unit);
      const key = JSON.stringify(item);
      if (!ids.has(key)) ids.set(key, ingredients.push(item) - 1);
      return ids.get(key)!;
    }),
    steps: steps.map(({ instruction, instructionEn, ...step }) => {
      vi.push(instruction);
      en.push(instructionEn);
      return step;
    }),
  }));
  return {
    rows, ingredients, amounts, units,
    titles: batch.map(r => r.title), titlesEn: batch.map(r => r.titleEn),
    descriptions: batch.map(r => r.description), descriptionsEn: batch.map(r => r.descriptionEn),
    // Keep English tokens within Latin-1 so browsers can store common steps in one byte per character.
    vi: packText(vi, 1024), en: packText(en, 128),
  };
}

export function unpackCatalog(data: ReturnType<typeof packCatalog>): Recipe[] {
  let ingredient = 0;
  let step = 0;
  return data.rows.map((row, i) => ({
    ...row,
    title: data.titles[i], titleEn: data.titlesEn[i],
    description: data.descriptions[i], descriptionEn: data.descriptionsEn[i],
    ingredients: row.ingredients.map(id => ({
      ...data.ingredients[id], amount: data.amounts[ingredient], unit: data.units[ingredient++],
    })),
    steps: row.steps.map(s => Object.assign({
      stepNumber: s.stepNumber,
      instruction: expandText(data.vi, step),
      instructionEn: expandText(data.en, step++),
    }, s)),
  }));
}
