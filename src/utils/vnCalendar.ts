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

export type HolidayId =
  | 'tet_nguyen_dan'
  | 'tet_duong_lich'
  | 'ngay_le_yeu_thuong'
  | 'ngay_le_sum_hop'
  | 'doan_ngo'
  | 'vu_lan'
  | 'trung_thu'
  | 'giang_sinh';

export type WeatherMood =
  | 'auto'
  | 'rainy_cool'
  | 'hot_sunny'
  | 'vegetarian_lunar'
  | 'weekend_feast'
  | `holiday:${HolidayId}`;

export interface HolidayDefinition {
  id: HolidayId;
  mood: `holiday:${HolidayId}`;
  nameVi: string;
  nameEn: string;
  shortVi: string;
  shortEn: string;
  dateHintVi: string;
  dateHintEn: string;
  headlineVi: string;
  headlineEn: string;
  featuredDishesVi: string[];
  featuredDishesEn: string[];
}

export interface HolidayMatch {
  holiday: HolidayDefinition;
  /** 0 = đang trong dịp lễ hôm nay; > 0 = còn N ngày nữa tới lễ. */
  daysUntil: number;
}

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
  activeHoliday: HolidayDefinition | null;
  upcomingHoliday: HolidayMatch | null;
}

export const VIETNAMESE_HOLIDAYS: HolidayDefinition[] = [
  {
    id: 'tet_nguyen_dan',
    mood: 'holiday:tet_nguyen_dan',
    nameVi: 'Tết Nguyên Đán & Tất Niên',
    nameEn: 'Lunar New Year (Tet)',
    shortVi: 'Tết Nguyên Đán',
    shortEn: 'Tet Holiday',
    dateHintVi: '23/12 - 5/1 ÂL',
    dateHintEn: 'Lunar 23/12 - 5/1',
    headlineVi: 'Mâm cỗ Tết cổ truyền - đậm vị sum vầy đầu năm',
    headlineEn: 'Traditional Tet feast - festive classics for family reunions',
    featuredDishesVi: ['Thịt kho tàu', 'Canh khổ qua nhồi thịt', 'Nem rán / Chả giò', 'Gà luộc', 'Xôi gấc'],
    featuredDishesEn: ['Caramel braised pork', 'Stuffed bitter melon soup', 'Crispy spring rolls', 'Poached chicken', 'Sticky rice'],
  },
  {
    id: 'tet_duong_lich',
    mood: 'holiday:tet_duong_lich',
    nameVi: 'Tết Dương Lịch (1/1)',
    nameEn: "New Year's Day (Jan 1)",
    shortVi: 'Tết Dương Lịch',
    shortEn: 'New Year',
    dateHintVi: '31/12 - 1/1',
    dateHintEn: 'Dec 31 - Jan 1',
    headlineVi: 'Tiệc đón năm mới - món nướng, lẩu nóng và khai vị gọn nhẹ',
    headlineEn: 'New Year celebration - hotpot, grilled mains and easy party dishes',
    featuredDishesVi: ['Lẩu nóng', 'Sườn nướng BBQ', 'Bò bít tết', 'Cánh gà chiên nước mắm', 'Tráng miệng'],
    featuredDishesEn: ['Hotpot', 'BBQ ribs', 'Steak', 'Crispy glazed chicken wings', 'Desserts'],
  },
  {
    id: 'ngay_le_yeu_thuong',
    mood: 'holiday:ngay_le_yeu_thuong',
    nameVi: 'Lễ 14/2, 8/3 & 20/10',
    nameEn: "Valentine's & Women's Day",
    shortVi: '14/2 · 8/3 · 20/10',
    shortEn: '14/2 · 8/3 · 20/10',
    dateHintVi: '14/2, 8/3, 20/10',
    dateHintEn: 'Feb 14, Mar 8, Oct 20',
    headlineVi: 'Bữa tối ấm áp dịp 14/2, 8/3, 20/10 - tinh tế mà dễ nấu tại nhà',
    headlineEn: 'Special dinner for loved ones - restaurant-style dishes made at home',
    featuredDishesVi: ['Cá hồi áp chảo', 'Mì Ý sốt kem / tôm bơ tỏi', 'Bò lúc lắc', 'Salad tươi', 'Tiramisu'],
    featuredDishesEn: ['Pan-seared salmon', 'Garlic butter shrimp pasta', 'Shaking beef', 'Fresh salad', 'Tiramisu'],
  },
  {
    id: 'ngay_le_sum_hop',
    mood: 'holiday:ngay_le_sum_hop',
    nameVi: 'Giỗ Tổ 10/3, 30/4 & Quốc Khánh 2/9',
    nameEn: 'National & Family Gathering Holidays',
    shortVi: 'Giỗ Tổ · 30/4 · 2/9',
    shortEn: 'National Holidays',
    dateHintVi: '10/3 ÂL · 30/4 · 2/9',
    dateHintEn: 'Lunar 10/3 · Apr 30 · Sep 2',
    headlineVi: 'Kỳ nghỉ lễ dài ngày - gợi ý mâm đãi cả nhà và tiệc cuối tuần',
    headlineEn: 'Long-weekend holiday feast - generous Vietnamese favorites for 4-6',
    featuredDishesVi: ['Phở bò / Bún bò', 'Gỏi cuốn tôm thịt', 'Sườn xào chua ngọt', 'Bò kho', 'Lẩu hải sản'],
    featuredDishesEn: ['Beef Pho / Bun Bo', 'Fresh spring rolls', 'Sweet & sour ribs', 'Beef stew', 'Seafood hotpot'],
  },
  {
    id: 'doan_ngo',
    mood: 'holiday:doan_ngo',
    nameVi: 'Tết Đoan Ngọ (5/5 ÂL)',
    nameEn: 'Dragon Boat / Doan Ngo (Lunar 5/5)',
    shortVi: 'Tết Đoan Ngọ',
    shortEn: 'Doan Ngo (5/5)',
    dateHintVi: '5/5 Âm lịch',
    dateHintEn: 'Lunar 5/5',
    headlineVi: 'Tết Đoan Ngọ 5/5 Âm lịch - món vịt, bánh xèo và chè giải nhiệt',
    headlineEn: 'Doan Ngo Festival - duck classics, crispy crepes and cooling sweets',
    featuredDishesVi: ['Vịt om sấu / Vịt nấu chao', 'Bánh xèo giòn', 'Gỏi vịt bắp cải', 'Chè giải nhiệt', 'Canh chua'],
    featuredDishesEn: ['Braised duck', 'Vietnamese crispy crepes', 'Duck cabbage salad', 'Sweet soup', 'Sour soup'],
  },
  {
    id: 'vu_lan',
    mood: 'holiday:vu_lan',
    nameVi: 'Lễ Vu Lan (15/7 ÂL)',
    nameEn: 'Vu Lan Festival (Lunar 15/7)',
    shortVi: 'Lễ Vu Lan',
    shortEn: 'Vu Lan (15/7)',
    dateHintVi: '15/7 Âm lịch',
    dateHintEn: 'Lunar 15/7',
    headlineVi: 'Mùa Vu Lan báo hiếu - ưu tiên mâm cơm chay thanh đạm, nhẹ bụng',
    headlineEn: 'Vu Lan filial piety season - peaceful, wholesome vegetarian meals',
    featuredDishesVi: ['Đậu hũ sốt cà / kho nấm', 'Canh nấm rau củ', 'Rau củ xào thập cẩm', 'Gỏi cuốn chay', 'Chè hạt sen'],
    featuredDishesEn: ['Braised tofu & mushrooms', 'Mushroom vegetable soup', 'Mixed stir-fry', 'Veggie rolls', 'Lotus sweet soup'],
  },
  {
    id: 'trung_thu',
    mood: 'holiday:trung_thu',
    nameVi: 'Tết Trung Thu (15/8 ÂL)',
    nameEn: 'Mid-Autumn Festival (Lunar 15/8)',
    shortVi: 'Tết Trung Thu',
    shortEn: 'Mid-Autumn',
    dateHintVi: '15/8 Âm lịch',
    dateHintEn: 'Lunar 15/8',
    headlineVi: 'Đêm rằm Trung Thu - mâm cơm đoàn viên và món tráng miệng phá cỗ',
    headlineEn: 'Mid-Autumn reunion - cozy family mains and festive sweet treats',
    featuredDishesVi: ['Gà nướng / Sườn nướng', 'Lẩu nấm / Lẩu thái', 'Gỏi gà xé phay', 'Chè & bánh ngọt', 'Trà hoa quả'],
    featuredDishesEn: ['Roast chicken / ribs', 'Mushroom hotpot', 'Shredded chicken salad', 'Sweet treats', 'Fruit tea'],
  },
  {
    id: 'giang_sinh',
    mood: 'holiday:giang_sinh',
    nameVi: 'Lễ Giáng Sinh (24-25/12)',
    nameEn: 'Christmas (Dec 24-25)',
    shortVi: 'Giáng Sinh',
    shortEn: 'Christmas',
    dateHintVi: '24-25/12',
    dateHintEn: 'Dec 24-25',
    headlineVi: 'Tiệc Giáng Sinh ấm cúng - món Âu dễ làm, gà nướng và bánh ngọt',
    headlineEn: 'Cozy Christmas dinner - roasted chicken, pasta, steaks and bakes',
    featuredDishesVi: ['Gà nướng mật ong / bơ tỏi', 'Bò bít tết', 'Mì Ý sốt kem / bò bằm', 'Súp bí đỏ', 'Bánh quy / Tiramisu'],
    featuredDishesEn: ['Roast chicken', 'Seared steak', 'Creamy pasta', 'Pumpkin soup', 'Cookies / Tiramisu'],
  },
];

const HOLIDAY_BY_ID = new Map<HolidayId, HolidayDefinition>(VIETNAMESE_HOLIDAYS.map((h) => [h.id, h]));

export function getHolidayById(id: HolidayId): HolidayDefinition | undefined {
  return HOLIDAY_BY_ID.get(id);
}

export function extractHolidayId(mood: WeatherMood): HolidayId | null {
  if (!mood.startsWith('holiday:')) return null;
  const id = mood.slice('holiday:'.length) as HolidayId;
  return HOLIDAY_BY_ID.has(id) ? id : null;
}

/** Kiểm tra một ngày cụ thể có rơi vào cửa sổ dịp lễ lớn nào không (ưu tiên khớp cả Âm lịch & Dương lịch). */
export function detectHolidayForDate(date: Date, lunar: LunarDateInfo = solarToLunar(date)): HolidayDefinition | null {
  const m = date.getMonth() + 1;
  const d = date.getDate();

  // 1. Lễ Âm lịch Việt Nam
  if ((lunar.month === 12 && lunar.day >= 23) || (lunar.month === 1 && lunar.day <= 5)) {
    return HOLIDAY_BY_ID.get('tet_nguyen_dan')!;
  }
  if (lunar.month === 3 && (lunar.day === 9 || lunar.day === 10)) {
    return HOLIDAY_BY_ID.get('ngay_le_sum_hop')!;
  }
  if (lunar.month === 5 && (lunar.day === 4 || lunar.day === 5)) {
    return HOLIDAY_BY_ID.get('doan_ngo')!;
  }
  if (lunar.month === 7 && lunar.day >= 13 && lunar.day <= 15) {
    return HOLIDAY_BY_ID.get('vu_lan')!;
  }
  if (lunar.month === 8 && lunar.day >= 12 && lunar.day <= 15) {
    return HOLIDAY_BY_ID.get('trung_thu')!;
  }

  // 2. Lễ Dương lịch phổ biến
  if (m === 1 && d === 1) {
    return HOLIDAY_BY_ID.get('tet_duong_lich')!;
  }
  if (m === 12 && (d === 24 || d === 25)) {
    return HOLIDAY_BY_ID.get('giang_sinh')!;
  }
  if (
    (m === 2 && d === 14) ||
    (m === 3 && d === 8) ||
    (m === 10 && d === 20)
  ) {
    return HOLIDAY_BY_ID.get('ngay_le_yeu_thuong')!;
  }
  if ((m === 4 && d === 30) || (m === 5 && d === 1) || (m === 9 && d === 2)) {
    return HOLIDAY_BY_ID.get('ngay_le_sum_hop')!;
  }

  return null;
}

/** Tìm dịp lễ gần nhất trong N ngày tới (mặc định 14 ngày) để gợi ý chuẩn bị thực đơn sớm. */
export function findNearestHoliday(date: Date = new Date(), lookaheadDays = 14): HolidayMatch | null {
  const base = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  for (let offset = 0; offset <= lookaheadDays; offset++) {
    const probe = new Date(base);
    probe.setDate(base.getDate() + offset);
    const lunar = solarToLunar(probe);
    const match = detectHolidayForDate(probe, lunar);
    // Đếm đến ngày chính, không đếm đến ngày bắt đầu gợi ý chuẩn bị.
    if (match?.id === 'giang_sinh' && probe.getDate() !== 25) continue;
    if (match?.id === 'tet_nguyen_dan' && lunar.month === 12) continue;
    if (match?.id === 'doan_ngo' && lunar.day < 5) continue;
    if (match?.id === 'ngay_le_sum_hop' && lunar.month === 3 && lunar.day === 9 &&
        !(probe.getMonth() === 3 && probe.getDate() === 30 || probe.getMonth() === 4 && probe.getDate() === 1)) continue;
    if ((match?.id === 'vu_lan' || match?.id === 'trung_thu') && lunar.day < 15) continue;
    if (match) {
      return { holiday: match, daysUntil: offset };
    }
  }
  return null;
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
  const activeHoliday = detectHolidayForDate(date, lunar);
  const upcomingHoliday = findNearestHoliday(date, 14);

  let recommendedMood: WeatherMood = 'hot_sunny';
  let headlineVi = 'Gợi ý cơm nhà đúng mùa hôm nay';
  let headlineEn = 'Seasonal home-cooking picks for today';
  let subtitleVi = `Nguyên liệu đang rộ mùa giá tốt: ${season.vi.slice(0, 4).join(', ')}.`;
  let subtitleEn = `Peak-season value ingredients: ${season.en.slice(0, 4).join(', ')}.`;

  if (activeHoliday) {
    recommendedMood = activeHoliday.mood;
    headlineVi = activeHoliday.headlineVi;
    headlineEn = activeHoliday.headlineEn;
    subtitleVi = `Gợi ý dịp ${activeHoliday.nameVi}: ${activeHoliday.featuredDishesVi.slice(0, 4).join(', ')}.`;
    subtitleEn = `Ideas for ${activeHoliday.nameEn}: ${activeHoliday.featuredDishesEn.slice(0, 4).join(', ')}.`;
  } else if (lunar.isMung1 || lunar.isRam) {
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
    activeHoliday,
    upcomingHoliday,
  };
}

export function recipeMatchesWeatherMood(recipe: Recipe, mood: WeatherMood): boolean {
  if (mood === 'auto') return true;
  const text = `${recipe.title} ${recipe.titleEn || ''} ${recipe.description} ${(recipe.tags || []).join(' ')}`.toLowerCase();

  if (mood === 'vegetarian_lunar' || mood === 'holiday:vu_lan') {
    return (
      recipe.category === 'chay' ||
      (/chay|đậu hũ|đậu phụ|nấm|rau|tofu|vegetarian/.test(text) &&
        !/(thịt|cá|tôm|bò|gà|sườn|mực|cua|heo|vịt|pork|beef|chicken|fish|shrimp)/.test(text))
    );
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
  if (mood === 'holiday:tet_nguyen_dan') {
    return /(kho tàu|kho trứng|khổ qua|nem rán|chả giò|gà luộc|gà hấp|xôi|bò kho|canh măng|giò|bánh chưng|thịt đông|gỏi|thịt kho|cá kho|chả lụa)/.test(text);
  }
  if (mood === 'holiday:tet_duong_lich') {
    return /(lẩu|nướng|bbq|bít tết|steak|cánh gà|gà chiên|tôm|bò lúc lắc|sườn|pizza|bánh|chè|tiramisu)/.test(text);
  }
  if (mood === 'holiday:ngay_le_yeu_thuong') {
    return (
      recipe.category === 'trang_mieng' ||
      /(cá hồi|salmon|tôm|shrimp|bít tết|steak|mì ý|pasta|bò lúc lắc|salad|tiramisu|bánh|sô cô la|chocolate|kem|sinh tố|bơ tỏi)/.test(text)
    );
  }
  if (mood === 'holiday:ngay_le_sum_hop') {
    return (
      recipe.servings >= 4 ||
      /(phở|bún bò|bún chả|lẩu|nướng|gỏi cuốn|chả giò|sườn|bò kho|cà ri|tôm|cá kho|thịt kho)/.test(text)
    );
  }
  if (mood === 'holiday:doan_ngo') {
    return (
      recipe.category === 'trang_mieng' ||
      /(vịt|duck|bánh xèo|chè|canh chua|nộm|gỏi|bún|bánh cuốn|cuốn)/.test(text)
    );
  }
  if (mood === 'holiday:trung_thu') {
    return (
      recipe.category === 'trang_mieng' ||
      /(lẩu|nướng|gà|sườn|chè|bánh|hạt sen|cốm|gỏi|trà|nước ép|sinh tố)/.test(text)
    );
  }
  if (mood === 'holiday:giang_sinh') {
    return (
      recipe.cuisineZone === 'western' ||
      /(bít tết|steak|pasta|mì ý|pizza|gà nướng|roast|súp|soup|salad|tiramisu|bánh quy|cookie|lasagna|gratin|bơ tỏi|sườn nướng|phô mai|cheese)/.test(text)
    );
  }
  return true;
}
