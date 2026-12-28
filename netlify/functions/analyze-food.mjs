import { createHash } from 'node:crypto';

import { createRateLimiter } from './lib/rate-limit.mjs';

const MODEL = process.env.GEMINI_VISION_MODEL || 'gemini-2.5-flash';
const MAX_BASE64_CHARS = 8_000_000;
export const MAX_BODY_BYTES = 9_000_000;
const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'];

const DAILY_LIMIT = 20;
const BURST_LIMIT = 5;

const SUPABASE_URL = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || '';
const AUTH_ENABLED = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export function isProductionRuntime(env = process.env) {
  if (env.NETLIFY_DEV === 'true' || env.NETLIFY_LOCAL === 'true') return false;
  return Boolean(
    env.AWS_LAMBDA_FUNCTION_NAME ||
    env.URL ||
    env.DEPLOY_URL ||
    env.SITE_ID ||
    env.NETLIFY === 'true'
  );
}

const IS_NETLIFY_PROD = isProductionRuntime();

// shortcut: bộ đếm chỉ tồn tại trong một tiến trình, cần kho chung khi áp hạn mức toàn hệ thống.
const limiter = createRateLimiter({ dailyLimit: DAILY_LIMIT, burstLimit: BURST_LIMIT });

if (!AUTH_ENABLED && !IS_NETLIFY_PROD) {
  console.warn(
    '[analyze-food] Chưa cấu hình SUPABASE_URL/SUPABASE_ANON_KEY phía máy chủ: chạy chế độ local, chỉ giới hạn theo IP.',
  );
}

const PROMPT_MEAL = `Bạn là chuyên gia dinh dưỡng Việt Nam. Nhìn ảnh và nhận diện món ăn trong khung hình.
Ưu tiên tên món Việt Nam (ví dụ "Cơm tấm sườn bì chả", "Phở bò", "Thịt kho trứng").
Ước lượng khối lượng phần ăn NHÌN THẤY trong ảnh (gram), năng lượng, đạm, tinh bột, béo và chất xơ (fiber) cho đúng phần đó.
Nếu ảnh là mâm cơm nhiều món, chọn món chiếm nhiều nhất làm dishName và liệt kê các món còn lại trong mảng items (mỗi món có name, grams, calories, protein, carbs, fat, fiber) cũng như trong note.
Nếu ảnh không phải món ăn, đặt confidence thấp và ghi rõ trong note.
Trả về JSON đúng schema. Mọi con số là ước tính, không phải số đo chính xác.
Chỉ dùng thông tin nhìn thấy trong ảnh; không suy đoán nguyên liệu không quan sát được.`;

const PROMPT_PANTRY = `Bạn là trợ lý quản lý tủ lạnh Việt Nam. Nhìn ảnh tủ lạnh hoặc rổ nguyên liệu và liệt kê TẤT CẢ thực phẩm/nguyên liệu nhìn thấy rõ trong ảnh vào mảng items (tối đa 15 mục).
Mỗi mục trong items gồm name (tên nguyên liệu tiếng Việt ngắn gọn, ví dụ "Trứng gà", "Cà chua", "Thịt ba chỉ"), grams (ước lượng gram, nếu không rõ ghi 250).
Đặt dishName = "Nguyên liệu tủ lạnh", grams = tổng gram ước tính, calories/protein/carbs/fat = 0, confidence theo độ rõ của ảnh.
Chỉ liệt kê thực phẩm thật sự thấy trong ảnh; không suy đoán. Trả về JSON đúng schema.`;

const PROMPT_RECEIPT = `Bạn là trợ lý đọc hóa đơn siêu thị Việt Nam. Đọc các dòng thực phẩm/nguyên liệu nấu ăn có trong ảnh hóa đơn và trả về vào mảng items (tối đa 15 mục, bỏ qua túi nilon, phí vận chuyển, khuyến mãi).
Mỗi mục trong items gồm name (tên nguyên liệu gọn gàng tiếng Việt), grams (khối lượng ước lượng gram, nếu chỉ có số lượng ghi 250), priceVnd (giá tiền VNĐ của dòng đó đọc được từ hóa đơn, số nguyên).
Đặt dishName = "Hóa đơn siêu thị", grams = 500, calories/protein/carbs/fat = 0, confidence theo độ rõ chữ trên hóa đơn.
Chỉ đọc thông tin có trên hóa đơn; không tự bịa mặt hàng. Trả về JSON đúng schema.`;

function resolvePromptForMode(mode) {
  if (mode === 'pantry') return PROMPT_PANTRY;
  if (mode === 'receipt') return PROMPT_RECEIPT;
  return PROMPT_MEAL;
}

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    dishName: { type: 'STRING' },
    nameEn: { type: 'STRING' },
    grams: { type: 'NUMBER' },
    calories: { type: 'NUMBER' },
    protein: { type: 'NUMBER' },
    carbs: { type: 'NUMBER' },
    fat: { type: 'NUMBER' },
    fiber: { type: 'NUMBER' },
    confidence: { type: 'NUMBER' },
    note: { type: 'STRING' },
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          grams: { type: 'NUMBER' },
          calories: { type: 'NUMBER' },
          protein: { type: 'NUMBER' },
          carbs: { type: 'NUMBER' },
          fat: { type: 'NUMBER' },
          fiber: { type: 'NUMBER' },
          priceVnd: { type: 'NUMBER' },
        },
        required: ['name'],
      },
    },
  },
  required: ['dishName', 'grams', 'calories', 'protein', 'carbs', 'fat', 'confidence'],
};

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
};

function json(status, payload, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...JSON_HEADERS, ...extraHeaders },
  });
}

function getClientIp(request, context) {
  // Ưu tiên IP do runtime (Netlify context.ip) hoặc socket nội bộ cung cấp;
  // không tin header x-forwarded-for / x-real-ip dễ bị giả mạo từ client.
  if (context && typeof context.ip === 'string' && context.ip.trim()) return context.ip.trim();
  if (IS_NETLIFY_PROD) {
    const nf = request.headers.get('x-nf-client-connection-ip');
    if (nf && nf.trim()) return nf.trim();
  }
  return 'local-unknown';
}

async function verifyAccessToken(token) {
  try {
    const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return null;
    const user = await response.json();
    return typeof user?.id === 'string' && user.id ? { id: user.id } : null;
  } catch {
    return null;
  }
}

async function checkSupabaseVisionQuota(token) {
  if (!AUTH_ENABLED || !token) return null;
  try {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/consume_vision_quota`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ p_daily_limit: DAILY_LIMIT, p_burst_limit: BURST_LIMIT }),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return null;
    const data = await response.json();
    if (!data || typeof data.allowed !== 'boolean') return null;
    return {
      allowed: data.allowed,
      retryAfter: Number(data.retryAfterSec) > 0 ? Number(data.retryAfterSec) : 60,
    };
  } catch {
    return null;
  }
}

/**
 * Khóa giới hạn: khi máy chủ bật xác thực (Supabase), bắt buộc phải có Bearer token hợp lệ.
 * Chỉ rơi về giới hạn theo mã băm IP ở chế độ chạy cục bộ chưa cấu hình xác thực.
 * Không log token, email hay IP gốc.
 */
export async function resolveRateKey(
  request,
  context,
  { authEnabled = AUTH_ENABLED, verifyToken = verifyAccessToken } = {},
) {
  const header = request.headers.get('authorization') || '';
  const token = header.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (authEnabled) {
    if (!token) return { error: 'unauthorized' };
    const user = await verifyToken(token);
    if (!user) return { error: 'unauthorized' };
    return { key: `user:${user.id}` };
  }
  const ipHash = createHash('sha256').update(getClientIp(request, context)).digest('hex').slice(0, 32);
  return { key: `ip:${ipHash}` };
}

export async function readImageBody(request) {
  if (Number(request.headers.get('content-length')) > MAX_BODY_BYTES) return null;
  if (!request.body) return '';

  // Đếm byte trong lúc đọc vì Content-Length có thể thiếu và tiếng Việt dùng nhiều byte.
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = '';
  for await (const chunk of request.body) {
    bytes += chunk.byteLength;
    if (bytes > MAX_BODY_BYTES) return null;
    text += decoder.decode(chunk, { stream: true });
  }
  return text + decoder.decode();
}

function parseDataUrl(value) {
  if (typeof value !== 'string') return null;
  const match = value.match(/^data:(image\/[a-z+.-]+);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) return null;
  return { mimeType: match[1].toLowerCase(), base64: match[2].replace(/\s+/g, '') };
}

function clamp(value, min, max) {
  if (typeof value !== 'number' && !(typeof value === 'string' && value.trim())) return null;
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  return Math.min(max, Math.max(min, number));
}

function cleanText(value, maxLength) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function parseModelJson(text) {
  const trimmed = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/, '').trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start < 0 || end <= start) return null;
    try {
      return JSON.parse(trimmed.slice(start, end + 1));
    } catch {
      return null;
    }
  }
}

export function normalizeAnalysis(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const dishName = cleanText(raw.dishName, 120);
  const grams = clamp(raw.grams, 5, 3000);
  const calories = clamp(raw.calories, 0, 5000);
  const protein = clamp(raw.protein, 0, 500);
  const carbs = clamp(raw.carbs, 0, 500);
  const fat = clamp(raw.fat, 0, 500);
  const rawConfidence = clamp(raw.confidence, 0, 100);
  if (rawConfidence === null) return null;
  const confidence = rawConfidence > 1 ? rawConfidence / 100 : rawConfidence;
  if (!dishName || grams === null || calories === null || protein === null || carbs === null || fat === null) {
    return null;
  }
  const fiber = clamp(raw.fiber, 0, 150);
  const rawItems = Array.isArray(raw.items) ? raw.items.slice(0, 15) : [];
  const items = rawItems
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return null;
      const name = cleanText(entry.name, 100);
      if (!name) return null;
      const itemGrams = clamp(entry.grams, 1, 2000);
      const itemCalories = clamp(entry.calories, 0, 3000);
      const itemProtein = clamp(entry.protein, 0, 300);
      const itemCarbs = clamp(entry.carbs, 0, 300);
      const itemFat = clamp(entry.fat, 0, 300);
      const itemFiber = clamp(entry.fiber, 0, 100);
      const itemPrice = clamp(entry.priceVnd, 0, 20_000_000);
      return {
        name,
        ...(itemGrams !== null ? { grams: Math.round(itemGrams) } : {}),
        ...(itemCalories !== null ? { calories: Math.round(itemCalories) } : {}),
        ...(itemProtein !== null ? { protein: Math.round(itemProtein * 10) / 10 } : {}),
        ...(itemCarbs !== null ? { carbs: Math.round(itemCarbs * 10) / 10 } : {}),
        ...(itemFat !== null ? { fat: Math.round(itemFat * 10) / 10 } : {}),
        ...(itemFiber !== null ? { fiber: Math.round(itemFiber * 10) / 10 } : {}),
        ...(itemPrice !== null ? { priceVnd: Math.round(itemPrice) } : {}),
      };
    })
    .filter(Boolean);

  return {
    dishName,
    nameEn: cleanText(raw.nameEn, 120) || undefined,
    grams: Math.round(grams),
    calories: Math.round(calories),
    protein: Math.round(protein * 10) / 10,
    carbs: Math.round(carbs * 10) / 10,
    fat: Math.round(fat * 10) / 10,
    ...(fiber !== null ? { fiber: Math.round(fiber * 10) / 10 } : {}),
    confidence: Math.round(confidence * 100) / 100,
    note: cleanText(raw.note, 300) || undefined,
    ...(items.length > 0 ? { items } : {}),
  };
}

async function analyzeWithGemini(apiKey, image, mode = 'meal') {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent`;
  const promptText = resolvePromptForMode(mode);
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [{ text: promptText }, { inline_data: { mime_type: image.mimeType, data: image.base64 } }],
        },
      ],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
        responseSchema: RESPONSE_SCHEMA,
      },
    }),
    signal: AbortSignal.timeout(30000),
  });

  if (!response.ok) {
    console.error('Gemini vision error', response.status);
    return { status: 502, body: { ok: false, code: 'upstream', error: 'Dịch vụ AI đang bận hoặc từ chối yêu cầu.' } };
  }

  const payload = await response.json();
  const text = (payload?.candidates?.[0]?.content?.parts || [])
    .map((part) => part?.text || '')
    .join('');
  const analysis = normalizeAnalysis(parseModelJson(text));
  if (!analysis) {
    return { status: 502, body: { ok: false, code: 'upstream', error: 'AI không trả về kết quả đọc được. Thử ảnh khác rõ hơn.' } };
  }
  return { status: 200, body: { ok: true, analysis, model: MODEL } };
}

export default async (request, context) => {
  if (request.method === 'GET') {
    const configured = Boolean(process.env.GEMINI_API_KEY) && (!IS_NETLIFY_PROD || AUTH_ENABLED);
    return json(200, {
      ok: true,
      configured,
      authRequired: AUTH_ENABLED,
      limits: { daily: DAILY_LIMIT, burstPerMinute: BURST_LIMIT },
    });
  }
  if (request.method !== 'POST') {
    return json(405, { ok: false, error: 'Method not allowed' });
  }
  if (!process.env.GEMINI_API_KEY) {
    return json(503, { ok: false, code: 'not_configured', error: 'Tính năng nhận diện ảnh hiện chưa được bật trên máy chủ.' });
  }
  if (IS_NETLIFY_PROD && !AUTH_ENABLED) {
    return json(503, { ok: false, code: 'not_configured', error: 'Máy chủ xác thực chưa được cấu hình cho tính năng nhận diện ảnh.' });
  }

  const identity = await resolveRateKey(request, context);
  if (identity.error === 'unauthorized') {
    return json(401, {
      ok: false,
      code: 'unauthorized',
      error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Đăng nhập lại rồi gửi ảnh.',
    });
  }

  const bearerToken = (request.headers.get('authorization') || '').match(/^Bearer\s+(.+)$/i)?.[1]?.trim() || '';
  const remoteDecision = await checkSupabaseVisionQuota(bearerToken);
  if (AUTH_ENABLED && IS_NETLIFY_PROD && remoteDecision === null) {
    return json(503, {
      ok: false,
      code: 'quota_unavailable',
      error: 'Không kiểm tra được hạn mức AI lúc này. Thử lại sau ít phút.',
    });
  }
  const decision = remoteDecision ?? limiter.check(identity.key);
  if (!decision.allowed) {
    return json(
      429,
      {
        ok: false,
        code: 'rate_limited',
        error: `Bạn đã gửi quá nhiều ảnh. Thử lại sau ${Math.max(1, Math.ceil(decision.retryAfter / 60))} phút.`,
      },
      { 'Retry-After': String(decision.retryAfter) },
    );
  }

  let body;
  try {
    const rawText = await readImageBody(request);
    if (rawText === null) {
      return json(413, { ok: false, code: 'invalid', error: 'Dữ liệu quá lớn. Hãy chọn ảnh nhỏ hơn.' });
    }
    body = JSON.parse(rawText);
  } catch {
    return json(400, { ok: false, code: 'invalid', error: 'Dữ liệu gửi lên không hợp lệ.' });
  }

  const image = parseDataUrl(body?.image);
  if (!image || !ALLOWED_MIME.includes(image.mimeType)) {
    return json(400, { ok: false, code: 'invalid', error: 'Chỉ nhận ảnh JPG, PNG hoặc WEBP.' });
  }
  if (body?.consent !== true) {
    return json(400, { ok: false, code: 'consent_required', error: 'Cần xác nhận đồng ý gửi ảnh tới dịch vụ AI.' });
  }
  if (image.base64.length > MAX_BASE64_CHARS) {
    return json(413, { ok: false, code: 'invalid', error: 'Ảnh quá lớn. Hãy chọn ảnh nhỏ hơn.' });
  }

  const mode = body?.mode === 'pantry' || body?.mode === 'receipt' ? body.mode : 'meal';

  try {
    const result = await analyzeWithGemini(process.env.GEMINI_API_KEY, image, mode);
    return json(result.status, result.body);
  } catch (error) {
    console.error('Gemini vision request failed', error?.name || 'error');
    return json(502, { ok: false, code: 'upstream', error: 'Không gọi được dịch vụ AI. Kiểm tra mạng rồi thử lại.' });
  }
};
