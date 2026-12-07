import type { Recipe } from '../types';

export interface LunarDateInfo {
  day: number;
  month: number;
  year: number;
  isMung1: boolean;
  isRam: boolean;
  isVegetarianDay: boolean;
  labelVi: string;
  labelEn: string;
}

export type WeatherMood = 'auto' | 'rainy_cool' | 'hot_sunny' | 'vegetarian_lunar' | 'weekend_feast';

export interface SeasonalContext {
  lunar: LunarDateInfo;
  month: number;
  seasonVi: string;
  seasonEn: string;
  seasonalProduceVi: string[];
  seasonalProduceEn: string[];
  recommendedMood: WeatherMood;
  headlineVi: string;
  headlineEn: string;
  subtitleVi: string;
  subtitleEn: string;
}

// Thuật toán quy đổi Dương lịch -> Âm lịch Việt Nam (múi giờ UTC+7, thuật toán thiên văn Hồ Ngọc Đức gọn nhẹ, chạy 100% offline).
const PI = Math.PI;

function jdFromDate(dd: number, mm: number, yy: number): number {
  const a = Math.floor((14 - mm) / 12);
  const y = yy + 4800 - a;
  const m = mm + 12 * a - 3;
  let jd =
    dd +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045;
  if (jd < 2299161) {
    jd = dd + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - 32083;
  }
  return jd;
}

function getNewMoonDay(k: number, timeZone: number): number {
  const T = k / 1236.85;
  const T2 = T * T;
  const T3 = T2 * T;
  const dr = PI / 180;
  let Jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
  Jd1 += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
  const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
  const Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
  const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
  let C1 = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M);
  C1 = C1 - 0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr);
  C1 -= 0.0004 * Math.sin(dr * 3 * Mpr);
  C1 = C1 + 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mpr));
  C1 = C1 - 0.0074 * Math.sin(dr * (M - Mpr)) + 0.0004 * Math.sin(dr * (2 * F + M));
  C1 = C1 - 0.0004 * Math.sin(dr * (2 * F - M)) - 0.0006 * Math.sin(dr * (2 * F + Mpr));
  C1 = C1 + 0.001 * Math.sin(dr * (2 * F - Mpr)) + 0.0005 * Math.sin(dr * (2 * Mpr + M));
  const deltat =
    T < -11
      ? 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3
      : -0.000278 + 0.000265 * T + 0.000262 * T2;
  const JdNew = Jd1 + C1 - deltat;
  return Math.floor(JdNew + 0.5 + timeZone / 24);
}

function getSunLongitude(jdn: number, timeZone: number): number {
  const T = (jdn - 2451545.5 - timeZone / 24) / 36525;
  const T2 = T * T;
  const dr = PI / 180;
  const M = 357.5291 + 35999.0503 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
  const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
  let DL = (1.9146 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M);
  DL += (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.00029 * Math.sin(dr * 3 * M);
  let L = (L0 + DL) * dr;
  L -= PI * 2 * Math.floor(L / (PI * 2));
  return Math.floor((L / PI) * 6);
}

function getLunarMonth11(yy: number, timeZone: number): number {
  const off = jdFromDate(31, 12, yy) - 2415021;
  const k = Math.floor(off / 29.530588853);
  let nm = getNewMoonDay(k, timeZone);
  const sunLong = getSunLongitude(nm, timeZone);
  if (sunLong >= 9) {
    nm = getNewMoonDay(k - 1, timeZone);
  }
  return nm;
}

function getLeapMonthOffset(a11: number, timeZone: number): number {
  const k = Math.floor((a11 - 2415021.076998695) / 29.530588853 + 0.5);
  let last = 0;
  let i = 1;
  let arc = getSunLongitude(getNewMoonDay(k + i, timeZone), timeZone);
  do {
    last = arc;
    i += 1;
    arc = getSunLongitude(getNewMoonDay(k + i, timeZone), timeZone);
  } while (arc !== last && i < 14);
  return i - 1;
}

export function solarToLunar(date: Date = new Date(), timeZone = 7): LunarDateInfo {
  const dd = date.getDate();
  const mm = date.getMonth() + 1;
  const yy = date.getFullYear();

  const dayNumber = jdFromDate(dd, mm, yy);
  const k = Math.floor((dayNumber - 2415021.076998695) / 29.530588853);
  let monthStart = getNewMoonDay(k + 1, timeZone);
  if (monthStart > dayNumber) {
    monthStart = getNewMoonDay(k, timeZone);
  }
  let a11 = getLunarMonth11(yy, timeZone);
  let b11 = a11;
  let lunarYear: number;
  if (a11 >= monthStart) {
    lunarYear = yy;
    a11 = getLunarMonth11(yy - 1, timeZone);
  } else {
    lunarYear = yy + 1;
    b11 = getLunarMonth11(yy + 1, timeZone);
  }
  const lunarDay = dayNumber - monthStart + 1;
  const diff = Math.floor((monthStart - a11) / 29);
  let lunarMonth = diff + 11;
  if (b11 - a11 > 365) {
    const leapMonthDiff = getLeapMonthOffset(a11, timeZone);
    if (diff >= leapMonthDiff) {
      lunarMonth = diff + 10;
    }
  }
  if (lunarMonth > 12) lunarMonth -= 12;
  if (lunarMonth >= 11 && diff < 4) lunarYear -= 1;

  const isMung1 = lunarDay === 1;
  const isRam = lunarDay === 15;
  const isVegetarianDay = isMung1 || isRam || lunarDay === 14 || lunarDay === 30;

  return {
    day: lunarDay,
    month: lunarMonth,
    year: lunarYear,
    isMung1,
    isRam,
    isVegetarianDay,
    labelVi: `${isMung1 ? 'Mùng 1' : isRam ? 'Rằm' : `Ngày ${lunarDay}`} tháng ${lunarMonth} Âm lịch`,
    labelEn: `Lunar ${lunarDay}/${lunarMonth}${isMung1 ? ' (New Moon)' : isRam ? ' (Full Moon)' : ''}`,
  };
}

const SEASONAL_PRODUCE_BY_QUARTER: Record<number, { vi: string[]; en: string[]; seasonVi: string; seasonEn: string }> = {
  1: {
    seasonVi: 'Mùa Xuân - mát dịu',
    seasonEn: 'Spring - crisp and mild',
    vi: ['Su hào', 'Bắp cải', 'Cải cúc', 'Măng tươi', 'Đậu hà lan'],
    en: ['Kohlrabi', 'Cabbage', 'Garland chrysanthemum', 'Bamboo shoots', 'Snow peas'],
  },
  2: {
    seasonVi: 'Mùa Hè - nắng nóng',
    seasonEn: 'Summer - warm and sunny',
    vi: ['Rau muống', 'Mồng tơi', 'Quả sấu', 'Bí đao', 'Khổ qua'],
    en: ['Water spinach', 'Malabar spinach', 'Dracontomelon', 'Winter melon', 'Bitter melon'],
  },
  3: {
    seasonVi: 'Mùa Thu - giao mùa',
    seasonEn: 'Autumn - breezy transition',
    vi: ['Bí đỏ', 'Khoai môn', 'Mướp hương', 'Cải ngọt', 'Hạt sen'],
    en: ['Pumpkin', 'Taro', 'Sponge gourd', 'Choy sum', 'Lotus seeds'],
  },
  4: {
    seasonVi: 'Mùa Đông - se lạnh',
    seasonEn: 'Winter - cool and cozy',
    vi: ['Cải thảo', 'Súp lơ', 'Cà rốt', 'Khoai tây', 'Gừng già'],
    en: ['Napa cabbage', 'Broccoli', 'Carrot', 'Potato', 'Mature ginger'],
  },
};

export function getSeasonalContext(date: Date = new Date()): SeasonalContext {
  const lunar = solarToLunar(date);
  const month = date.getMonth() + 1;
  const quarter = month <= 3 ? 1 : month <= 6 ? 2 : month <= 9 ? 3 : 4;
  const season = SEASONAL_PRODUCE_BY_QUARTER[quarter];
  const isWeekend = date.getDay() === 0 || date.getDay() === 6;

  let recommendedMood: WeatherMood = 'hot_sunny';
  let headlineVi = 'Gợi ý cơm nhà đúng mùa hôm nay';
  let headlineEn = 'Seasonal home-cooking picks for today';
  let subtitleVi = `Nguyên liệu đang rộ mùa giá tốt: ${season.vi.slice(0, 4).join(', ')}.`;
  let subtitleEn = `Peak-season value ingredients: ${season.en.slice(0, 4).join(', ')}.`;

  if (lunar.isMung1 || lunar.isRam) {
    recommendedMood = 'vegetarian_lunar';
    headlineVi = lunar.isMung1
      ? 'Hôm nay Mùng 1 Âm lịch - gợi ý mâm chay thanh tịnh'
      : 'Hôm nay ngày Rằm - gợi ý mâm chay nhẹ bụng';
    headlineEn = lunar.isMung1
      ? 'Lunar 1st today - light vegetarian picks'
      : 'Full Moon day today - wholesome vegetarian picks';
    subtitleVi = `${lunar.labelVi}. Dễ dàng lọc món chay hoặc chuyển thực đơn hôm nay sang chế độ Chay.`;
    subtitleEn = `${lunar.labelEn}. Filter vegetarian dishes or switch today's menu to Vegetarian in one tap.`;
  } else if (isWeekend) {
    recommendedMood = 'weekend_feast';
    headlineVi = 'Cuối tuần sum họp - mâm cơm thịnh soạn cho cả nhà';
    headlineEn = 'Weekend gathering - hearty family feast ideas';
    subtitleVi = `Thích hợp làm món kho, lẩu hoặc món nước đãi gia đình 4-6 người (${lunar.labelVi}).`;
    subtitleEn = `Great time for braised classics, hotpot, or noodle soups for 4-6 people (${lunar.labelEn}).`;
  } else if (quarter === 4 || quarter === 1) {
    recommendedMood = 'rainy_cool';
    headlineVi = 'Trời mát lạnh - ưu tiên món kho gừng, canh nóng ấm bụng';
    headlineEn = 'Cool weather - warming braised dishes and hot soups';
    subtitleVi = `Rau củ đúng mùa: ${season.vi.slice(0, 4).join(', ')}.`;
    subtitleEn = `Seasonal produce: ${season.en.slice(0, 4).join(', ')}.`;
  } else {
    recommendedMood = 'hot_sunny';
    headlineVi = 'Trời oi nóng - ưu tiên canh chua, rau luộc giải nhiệt';
    headlineEn = 'Warm weather - cooling soups and light stir-fries';
    subtitleVi = `Rau củ giải nhiệt đúng mùa: ${season.vi.slice(0, 4).join(', ')}.`;
    subtitleEn = `Cooling seasonal produce: ${season.en.slice(0, 4).join(', ')}.`;
  }

  return {
    lunar,
    month,
    seasonVi: season.seasonVi,
    seasonEn: season.seasonEn,
    seasonalProduceVi: season.vi,
    seasonalProduceEn: season.en,
    recommendedMood,
    headlineVi,
    headlineEn,
    subtitleVi,
    subtitleEn,
  };
}

export function recipeMatchesWeatherMood(recipe: Recipe, mood: WeatherMood): boolean {
  if (mood === 'auto') return true;
  const text = `${recipe.title} ${recipe.description} ${(recipe.tags || []).join(' ')}`.toLowerCase();

  if (mood === 'vegetarian_lunar') {
    return recipe.category === 'chay' || /chay|đậu hũ|đậu phụ|nấm|rau/.test(text) && !/(thịt|cá|tôm|bò|gà|sườn|mực|cua)/.test(text);
  }
  if (mood === 'rainy_cool') {
    return (
      recipe.category === 'man' ||
      /(kho|rim|gừng|tiêu|lẩu|nướng|phở|bún bò|cháo|cà ri|hầm)/.test(text)
    );
  }
  if (mood === 'hot_sunny') {
    return (
      recipe.category === 'canh' ||
      recipe.category === 'xao' ||
      recipe.category === 'trang_mieng' ||
      /(canh chua|nộm|gỏi|luộc|thanh mát|giải nhiệt|chè|mồng tơi|bí đao)/.test(text)
    );
  }
  if (mood === 'weekend_feast') {
    return recipe.servings >= 4 || recipe.difficulty !== 'easy' || /(kho tàu|phở|bún|lẩu|nướng|sườn|bò|gà)/.test(text);
  }
  return true;
}
