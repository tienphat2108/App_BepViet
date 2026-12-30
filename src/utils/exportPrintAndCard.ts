import { timeLabel } from './mealDbReview';
import { formatVnd } from './i18n';
import { resolveLocalImage } from '../assets/images';
import type { Language, Recipe, WeeklyMealPlan } from '../types';
import type { kitchenRecap } from '../services/kitchenStories';
import {
  calculateDailyMealPlanCalories,
  estimateDailyMealPlanCostVnd,
  WEEKDAY_ORDER,
} from './mealRandomizer';
import { scaleFactor, scaleInstructionText } from './servings';
import { formatScaledMeasure } from './recipeLocalization';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function slugifyFileName(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'bep-viet';
}

const BASE_PRINT_CSS = `
  @page { size: A4; margin: 14mm; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    color: #1c1917;
    background: #ffffff;
    font-size: 12px;
    line-height: 1.5;
  }
  .header {
    border-bottom: 2px solid #1c1917;
    padding-bottom: 10px;
    margin-bottom: 14px;
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    gap: 16px;
  }
  .brand { font-size: 10px; letter-spacing: 0.14em; text-transform: uppercase; color: #b45309; font-weight: 700; }
  h1 { margin: 4px 0 0; font-size: 22px; line-height: 1.2; font-weight: 700; }
  .meta { display: flex; flex-wrap: wrap; gap: 14px; font-size: 11px; color: #57534e; margin-top: 6px; font-variant-numeric: tabular-nums; }
  .grid { display: grid; grid-template-columns: 1fr 1.6fr; gap: 18px; }
  .section-title { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; border-bottom: 1px solid #d6d3d1; padding-bottom: 4px; margin: 0 0 8px; }
  ul.ing-list { list-style: none; padding: 0; margin: 0; }
  ul.ing-list li { display: flex; justify-content: space-between; gap: 8px; padding: 4px 0; border-bottom: 1px dotted #e7e5e4; }
  ol.step-list { padding-left: 18px; margin: 0; }
  ol.step-list li { margin-bottom: 8px; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  th, td { border: 1px solid #d6d3d1; padding: 6px 8px; text-align: left; vertical-align: top; font-size: 11px; }
  th { background: #f5f5f4; font-weight: 700; }
  .num { font-variant-numeric: tabular-nums; white-space: nowrap; }
  .footer { margin-top: 16px; padding-top: 8px; border-top: 1px solid #e7e5e4; font-size: 10px; color: #78716c; display: flex; justify-content: space-between; }
`;

function portionCount(value: number, fallback: number) {
  return Number.isFinite(value) ? Math.max(1, Math.round(value)) : fallback;
}

export function buildRecipePrintHtml(
  recipe: Recipe,
  options: { servings?: number; language?: Language } = {},
): string {
  const isEn = options.language === 'en';
  const servings = portionCount(options.servings ?? recipe.servings, 2);
  const factor = scaleFactor(servings, recipe.servings || 2);
  const title = isEn && recipe.titleEn ? recipe.titleEn : recipe.title;
  const description = isEn && recipe.descriptionEn ? recipe.descriptionEn : recipe.description;

  const ingredientsHtml = recipe.ingredients
    .map((ing) => {
      const name = isEn && ing.nameEn ? ing.nameEn : ing.name;
      const qty = formatScaledMeasure(ing.amount, ing.unit, factor, options.language ?? 'vi');
      return `<li><span>${escapeHtml(name)}</span><strong class="num">${escapeHtml(qty)}</strong></li>`;
    })
    .join('');

  const stepsHtml = recipe.steps
    .map((step) => {
      const raw = isEn && step.instructionEn ? step.instructionEn : step.instruction;
      const text = scaleInstructionText(raw, factor);
      return `<li>${escapeHtml(text)}</li>`;
    })
    .join('');

  return `<!doctype html>
<html lang="${isEn ? 'en' : 'vi'}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)} - Bếp Việt</title>
  <style>${BASE_PRINT_CSS}</style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">Bếp Việt · ${escapeHtml(recipe.country || 'Việt Nam')}</div>
      <h1>${escapeHtml(title)}</h1>
      <div class="meta">
        <span>${escapeHtml(String(servings))} ${isEn ? 'servings' : 'khẩu phần'}</span>
        <span>${escapeHtml(timeLabel(recipe, isEn))}</span>
        <span>${Number.isFinite(Number(recipe.calories)) ? Math.round(Number(recipe.calories)) : 0} kcal / ${isEn ? 'serving' : 'phần'}</span>
        <span>P ${Number.isFinite(Number(recipe.protein)) ? Math.round(Number(recipe.protein)) : 0}g · C ${Number.isFinite(Number(recipe.carbs)) ? Math.round(Number(recipe.carbs)) : 0}g · F ${Number.isFinite(Number(recipe.fat)) ? Math.round(Number(recipe.fat)) : 0}g</span>
      </div>
    </div>
  </div>
  ${description ? `<p style="margin:0 0 14px;color:#44403c;">${escapeHtml(description)}</p>` : ''}
  <div class="grid">
    <section>
      <h2 class="section-title">${isEn ? 'Ingredients' : 'Nguyên liệu'}</h2>
      <ul class="ing-list">${ingredientsHtml}</ul>
    </section>
    <section>
      <h2 class="section-title">${isEn ? 'Cooking steps' : 'Các bước thực hiện'}</h2>
      <ol class="step-list">${stepsHtml}</ol>
    </section>
  </div>
  <div class="footer">
    <span>Bếp Việt Studio</span>
    <span>${isEn ? 'Printed recipe sheet (A4)' : 'Phiếu công thức chuẩn in A4'}</span>
  </div>
</body>
</html>`;
}

export function buildWeeklyMenuPrintHtml(
  weeklyPlan: WeeklyMealPlan,
  options: { householdSize?: number; weeklyBudgetVnd?: number; language?: Language } = {},
): string {
  const isEn = options.language === 'en';
  const householdSize = portionCount(options.householdSize ?? 3, 3);

  const dishName = (recipe: Recipe | null) => {
    if (!recipe) return '-';
    return escapeHtml(isEn && recipe.titleEn ? recipe.titleEn : recipe.title);
  };

  let totalCost = 0;
  let totalKcal = 0;

  const rowsHtml = WEEKDAY_ORDER.map((day) => {
    const plan = weeklyPlan.days[day.key];
    const kcal = calculateDailyMealPlanCalories(plan).total;
    const cost = estimateDailyMealPlanCostVnd(plan, householdSize);
    totalCost += cost;
    totalKcal += kcal;

    const lunchList = [plan.lunch.man, plan.lunch.canh, plan.lunch.xao].filter(Boolean).map(dishName).join('<br/>');
    const dinnerList = [plan.dinner.man, plan.dinner.canh, plan.dinner.xao].filter(Boolean).map(dishName).join('<br/>');

    return `<tr>
      <td><strong>${escapeHtml(isEn ? day.labelEn : day.labelVi)}</strong></td>
      <td>${dishName(plan.breakfast)}</td>
      <td>${lunchList || '-'}</td>
      <td>${dinnerList || '-'}</td>
      <td class="num">${kcal.toLocaleString(isEn ? 'en-US' : 'vi-VN')} kcal<br/>~${formatVnd(cost, isEn ? 'en' : 'vi')}</td>
    </tr>`;
  }).join('');

  return `<!doctype html>
<html lang="${isEn ? 'en' : 'vi'}">
<head>
  <meta charset="utf-8" />
  <title>${isEn ? '7-Day Meal Plan' : 'Thực đơn 7 ngày'} - Bếp Việt</title>
  <style>${BASE_PRINT_CSS}</style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">Bếp Việt · ${escapeHtml(weeklyPlan.weekStartDate)}</div>
      <h1>${isEn ? '7-Day Family Meal Plan (Mon - Sun)' : 'Thực Đơn Gia Đình 7 Ngày (T2 - CN)'}</h1>
      <div class="meta">
        <span>${escapeHtml(String(householdSize))} ${isEn ? 'people' : 'người ăn'}</span>
        <span>${isEn ? 'Avg' : 'Trung bình'} ${Math.round(totalKcal / 7).toLocaleString(isEn ? 'en-US' : 'vi-VN')} kcal/${isEn ? 'day' : 'ngày'}</span>
        <span>${isEn ? 'Est. total' : 'Dự toán 7 ngày'}: ~${formatVnd(totalCost, isEn ? 'en' : 'vi')}</span>
        ${Number.isFinite(Number(options.weeklyBudgetVnd)) && Number(options.weeklyBudgetVnd) > 0 ? `<span>${isEn ? 'Budget' : 'Định mức'}: ${formatVnd(Math.round(Number(options.weeklyBudgetVnd)), isEn ? 'en' : 'vi')}</span>` : ''}
      </div>
    </div>
  </div>
  <table>
    <thead>
      <tr>
        <th style="width:12%;">${isEn ? 'Day' : 'Ngày'}</th>
        <th style="width:18%;">${isEn ? 'Breakfast' : 'Bữa sáng'}</th>
        <th style="width:29%;">${isEn ? 'Lunch (3 dishes)' : 'Bữa trưa (3 món)'}</th>
        <th style="width:29%;">${isEn ? 'Dinner (3 dishes)' : 'Bữa tối (3 món)'}</th>
        <th style="width:12%;">${isEn ? 'Stats' : 'Ước tính'}</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="footer">
    <span>Bếp Việt Studio</span>
    <span>${isEn ? 'Pin this sheet on your fridge (A4)' : 'In khổ A4 dán tủ lạnh cho cả tuần'}</span>
  </div>
</body>
</html>`;
}

/** In HTML qua iframe ẩn để tránh bị trình duyệt chặn popup và không phá giao diện chính. */
export function printHtmlDocument(html: string): boolean {
  if (typeof document === 'undefined') return false;
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  // Chặn thực thi script bên trong khung in A4 (phòng thủ nhiều lớp bên cạnh escapeHtml).
  iframe.setAttribute('sandbox', 'allow-same-origin allow-modals');
  iframe.style.position = 'fixed';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  document.body.appendChild(iframe);

  const cleanup = () => {
    window.setTimeout(() => {
      iframe.remove();
    }, 500);
  };

  const doc = iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    cleanup();
    return false;
  }

  doc.open();
  doc.write(html);
  doc.close();
  iframe.contentWindow.focus();
  iframe.contentWindow.addEventListener('afterprint', cleanup, { once: true });
  iframe.contentWindow.print();
  // Dự phòng dọn iframe nếu trình duyệt không phát sự kiện afterprint.
  window.setTimeout(cleanup, 15_000);
  return true;
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number,
): number {
  const words = text.trim().split(/\s+/);
  let line = '';
  let lineCount = 0;
  let cursorY = y;

  for (let i = 0; i < words.length; i += 1) {
    const candidate = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(candidate).width > maxWidth && line) {
      lineCount += 1;
      if (lineCount >= maxLines) {
        ctx.fillText(`${line}...`, x, cursorY);
        return cursorY + lineHeight;
      }
      ctx.fillText(line, x, cursorY);
      cursorY += lineHeight;
      line = words[i];
    } else {
      line = candidate;
    }
  }
  if (line) {
    ctx.fillText(line, x, cursorY);
    cursorY += lineHeight;
  }
  return cursorY;
}

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function downloadCanvasPng(canvas: HTMLCanvasElement, filename: string): boolean {
  try {
    const url = canvas.toDataURL('image/png');
    if (!url.startsWith('data:image/png')) return false;
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    return true;
  } catch {
    return false;
  }
}

function drawDishPhoto(ctx: CanvasRenderingContext2D, img: HTMLImageElement) {
  const scale = Math.max(1080 / img.width, 540 / img.height);
  const w = img.width * scale;
  const h = img.height * scale;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, 1080, 540);
  ctx.clip();
  ctx.drawImage(img, (1080 - w) / 2, (540 - h) / 2, w, h);
  ctx.restore();
}

export async function exportKitchenRecapPng(
  recap: ReturnType<typeof kitchenRecap>, top: Recipe | null, language: Language,
): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  const en = language === 'en';
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1080;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  const dish = top && !top.isPrivate && top.id === recap.topRecipeId ? top : null;
  const img = dish?.image ? await loadImageSafe(resolveLocalImage(dish.image)) : null;
  ctx.fillStyle = '#fafaf9';
  ctx.fillRect(0, 0, 1080, 1080);
  if (img) drawDishPhoto(ctx, img);
  const y = img ? 620 : 240;
  ctx.fillStyle = '#92400e';
  ctx.font = 'bold 32px "Segoe UI", sans-serif';
  ctx.fillText(`BẾP VIỆT     /     ${recap.start} - ${recap.end}`, 64, y);
  ctx.fillStyle = '#1c1917';
  ctx.font = 'bold 64px "Segoe UI", Arial, sans-serif';
  const days = en ? `${recap.days} cooking days` : `${recap.days} ngày vào bếp`;
  const recipes = en ? `${recap.recipes} dishes` : `${recap.recipes} món`;
  ctx.fillText(`${days}   ·   ${recipes}`, 64, y + 120, 952);
  if (dish) {
    ctx.fillStyle = '#57534e';
    ctx.font = '30px "Segoe UI", sans-serif';
    ctx.fillText(en ? 'Most frequently cooked' : 'Món nấu nhiều ngày nhất', 64, y + 222);
    ctx.fillStyle = '#1c1917';
    ctx.font = 'bold 44px "Segoe UI", Arial, sans-serif';
    drawWrappedText(ctx, en && dish.titleEn || dish.title, 64, y + 292, 952, 56, 2);
  }
  return downloadCanvasPng(canvas, `BepViet-${recap.start}-${recap.end}.png`);
}

export async function exportRecipeCardPng(
  recipe: Recipe,
  options: { servings?: number; language?: Language } = {},
): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  const isEn = options.language === 'en';
  const servings = portionCount(options.servings ?? recipe.servings, 2);
  const factor = scaleFactor(servings, recipe.servings || 2);
  const title = isEn && recipe.titleEn ? recipe.titleEn : recipe.title;

  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  // Warm paper canvas
  ctx.fillStyle = '#fafaf9';
  ctx.fillRect(0, 0, 1080, 1350);

  // Dish photo header (1080 x 540)
  const img = await loadImageSafe(resolveLocalImage(recipe.image));
  if (img) {
    drawDishPhoto(ctx, img);
  } else {
    ctx.fillStyle = '#292524';
    ctx.fillRect(0, 0, 1080, 540);
  }

  // Accent divider
  ctx.fillStyle = '#b45309';
  ctx.fillRect(64, 580, 96, 5);

  // Eyebrow & title
  ctx.fillStyle = '#b45309';
  ctx.font = '600 22px "Segoe UI", Arial, sans-serif';
  ctx.fillText(`BẾP VIỆT  ·  ${(recipe.country || 'Việt Nam').toUpperCase()}`, 64, 622);

  ctx.fillStyle = '#1c1917';
  ctx.font = '700 48px Georgia, "Times New Roman", serif';
  const afterTitleY = drawWrappedText(ctx, title, 64, 684, 952, 58, 2);

  // Stats strip
  const statsY = afterTitleY + 18;
  ctx.fillStyle = '#f5f5f4';
  ctx.fillRect(64, statsY, 952, 82);
  ctx.strokeStyle = '#e7e5e4';
  ctx.lineWidth = 2;
  ctx.strokeRect(64, statsY, 952, 82);

  const stats = [
    `${servings} ${isEn ? 'servings' : 'khẩu phần'}`,
    `${timeLabel(recipe, isEn)}`,
    `${Number.isFinite(recipe.calories) ? recipe.calories : 0} kcal`,
    `P ${Number.isFinite(recipe.protein) ? recipe.protein : 0}g · C ${Number.isFinite(recipe.carbs) ? recipe.carbs : 0}g · F ${Number.isFinite(recipe.fat) ? recipe.fat : 0}g`,
  ];
  ctx.fillStyle = '#1c1917';
  ctx.font = '600 24px "Segoe UI", Arial, sans-serif';
  ctx.fillText(stats.join('   |   '), 92, statsY + 50);

  // Ingredients preview (up to 8 lines)
  let ingY = statsY + 132;
  ctx.fillStyle = '#78716c';
  ctx.font = '700 20px "Segoe UI", Arial, sans-serif';
  ctx.fillText(isEn ? 'KEY INGREDIENTS' : 'NGUYÊN LIỆU CHÍNH', 64, ingY);
  ingY += 38;

  ctx.font = '400 24px "Segoe UI", Arial, sans-serif';
  recipe.ingredients.slice(0, 8).forEach((ing) => {
    const name = isEn && ing.nameEn ? ing.nameEn : ing.name;
    const qty = formatScaledMeasure(ing.amount, ing.unit, factor, options.language ?? 'vi');
    ctx.fillStyle = '#1c1917';
    ctx.fillText(`•  ${name}`, 64, ingY);
    ctx.fillStyle = '#57534e';
    const qtyWidth = ctx.measureText(qty).width;
    ctx.fillText(qty, 1016 - qtyWidth, ingY);
    ingY += 42;
  });

  // Footer
  ctx.strokeStyle = '#d6d3d1';
  ctx.beginPath();
  ctx.moveTo(64, 1264);
  ctx.lineTo(1016, 1264);
  ctx.stroke();
  ctx.fillStyle = '#78716c';
  ctx.font = '500 20px "Segoe UI", Arial, sans-serif';
  ctx.fillText('Bếp Việt Studio · Cẩm nang nấu ăn & dinh dưỡng', 64, 1304);

  return downloadCanvasPng(canvas, `${slugifyFileName(title)}-the-mon.png`);
}

export async function exportWeeklyMenuCardPng(
  weeklyPlan: WeeklyMealPlan,
  options: { householdSize?: number; language?: Language } = {},
): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  const isEn = options.language === 'en';
  const householdSize = portionCount(options.householdSize ?? 3, 3);
  if (WEEKDAY_ORDER.some(day => !weeklyPlan.days?.[day.key])) return false;

  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  ctx.fillStyle = '#fafaf9';
  ctx.fillRect(0, 0, 1080, 1350);

  // Editorial top bar
  ctx.fillStyle = '#1c1917';
  ctx.fillRect(0, 0, 1080, 184);
  ctx.fillStyle = '#f59e0b';
  ctx.font = '600 20px "Segoe UI", Arial, sans-serif';
  ctx.fillText(`BẾP VIỆT  ·  ${weeklyPlan.weekStartDate}`, 64, 66);
  ctx.fillStyle = '#fafaf9';
  ctx.font = '700 44px Georgia, "Times New Roman", serif';
  ctx.fillText(
    isEn ? `7-Day Meal Plan (${householdSize} people)` : `Thực Đơn 7 Ngày (${householdSize} người)`,
    64,
    130,
  );

  let y = 232;
  WEEKDAY_ORDER.forEach((day) => {
    const plan = weeklyPlan.days[day.key];
    const kcal = calculateDailyMealPlanCalories(plan).total;
    const cost = estimateDailyMealPlanCostVnd(plan, householdSize);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(56, y, 968, 134);
    ctx.strokeStyle = '#e7e5e4';
    ctx.lineWidth = 2;
    ctx.strokeRect(56, y, 968, 134);

    // Day badge
    ctx.fillStyle = '#1c1917';
    ctx.fillRect(76, y + 20, 92, 42);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 22px "Segoe UI", Arial, sans-serif';
    ctx.fillText(isEn ? day.shortEn : day.shortVi, 102, y + 49);

    ctx.fillStyle = '#78716c';
    ctx.font = '600 18px "Segoe UI", Arial, sans-serif';
    ctx.fillText(`${kcal} kcal`, 76, y + 92);
    ctx.fillText(`~${formatVnd(cost, isEn ? 'en' : 'vi')}`, 76, y + 116, 106);

    const pick = (r: Recipe | null) => (r ? (isEn && r.titleEn ? r.titleEn : r.title) : '-');
    const line1 = `${isEn ? 'Breakfast' : 'Sáng'}: ${pick(plan.breakfast)}`;
    const line2 = `${isEn ? 'Lunch' : 'Trưa'}: ${pick(plan.lunch.man)} · ${pick(plan.lunch.canh)}`;
    const line3 = `${isEn ? 'Dinner' : 'Tối'}: ${pick(plan.dinner.man)} · ${pick(plan.dinner.xao)}`;

    ctx.fillStyle = '#1c1917';
    ctx.font = '600 21px "Segoe UI", Arial, sans-serif';
    drawWrappedText(ctx, line1, 192, y + 42, 810, 26, 1);
    ctx.fillStyle = '#44403c';
    ctx.font = '400 20px "Segoe UI", Arial, sans-serif';
    drawWrappedText(ctx, line2, 192, y + 78, 810, 26, 1);
    drawWrappedText(ctx, line3, 192, y + 110, 810, 26, 1);

    y += 148;
  });

  ctx.fillStyle = '#78716c';
  ctx.font = '500 20px "Segoe UI", Arial, sans-serif';
  ctx.fillText(isEn ? 'Bếp Việt Studio · Share with family or print on A4' : 'Bếp Việt Studio · Lưu ảnh chia sẻ gia đình hoặc in khổ A4', 56, 1314);

  return downloadCanvasPng(canvas, `thuc-don-7-ngay-${weeklyPlan.weekStartDate}.png`);
}
