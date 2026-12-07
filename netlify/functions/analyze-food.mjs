import { createHash } from 'node:crypto';

import { createRateLimiter } from './lib/rate-limit.mjs';

const MODEL = process.env.GEMINI_VISION_MODEL || 'gemini-2.5-flash';
const MAX_BASE64_CHARS = 8_000_000;
const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'];

const DAILY_LIMIT = 20;
const BURST_LIMIT = 5;

const SUPABASE_URL = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || '';
const AUTH_ENABLED = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

// Giới hạn nằm trong bộ nhớ của từng function instance: đủ chặn lạm dụng thông thường
// nhưng không bền vững qua cold start hoặc khi Netlify chạy nhiều instance.
// Đề xuất production (chưa triển khai vì cần dịch vụ ngoài hoặc bảng Supabase riêng):
// lưu bộ đếm theo khóa user/ngày trong bảng Postgres của Supabase và dọn định kỳ,
// hoặc dùng Redis/Upstash có TTL. Không thêm dịch vụ trả phí khi chưa được duyệt.
const limiter = createRateLimiter({ dailyLimit: DAILY_LIMIT, burstLimit: BURST_LIMIT });

if (!AUTH_ENABLED) {
  console.warn(
    '[analyze-food] Chưa cấu hình SUPABASE_URL/SUPABASE_ANON_KEY phía máy chủ: chạy chế độ local, chỉ giới hạn theo IP.',
  );
}

const PROMPT = `Bạn là chuyên gia dinh dưỡng Việt Nam. Nhìn ảnh và nhận diện món ăn trong khung hình.
Ưu tiên tên món Việt Nam (ví dụ "Cơm tấm sườn bì chả", "Phở bò", "Thịt kho trứng").
Ước lượng khối lượng phần ăn NHÌN THẤY trong ảnh (gram), năng lượng, đạm, tinh bột, béo và chất xơ (fiber) cho đúng phần đó.
Nếu ảnh là mâm cơm nhiều món, chọn món chiếm nhiều nhất làm dishName và liệt kê các món còn lại trong mảng items (mỗi món có name, grams, calories, protein, carbs, fat, fiber) cũng như trong note.
Nếu ảnh không phải món ăn, đặt confidence thấp và ghi rõ trong note.
Trả về JSON đúng schema. Mọi con số là ước tính, không phải số đo chính xác.
Chỉ dùng thông tin nhìn thấy trong ảnh; không suy đoán nguyên liệu không quan sát được.`;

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
  if (context && typeof context.ip === 'string' && context.ip) return context.ip;
  const nf = request.headers.get('x-nf-client-connection-ip');
  if (nf) return nf.trim();
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  const real = request.headers.get('x-real-ip');
  if (real) return real.trim();
  return 'unknown';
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

function parseDataUrl(value) {
  if (typeof value !== 'string') return null;
  const match = value.match(/^data:(image\/[a-z+.-]+);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) return null;
  return { mimeType: match[1].toLowerCase(), base64: match[2].replace(/\s+/g, '') };
}

function clamp(value, min, max) {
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

function normalizeAnalysis(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const dishName = cleanText(raw.dishName, 120);
  const grams = clamp(raw.grams, 5, 3000);
  const calories = clamp(raw.calories, 0, 5000);
  const protein = clamp(raw.protein, 0, 500);
  const carbs = clamp(raw.carbs, 0, 500);
  const fat = clamp(raw.fat, 0, 500);
  const rawConfidence = Number(raw.confidence);
  if (!Number.isFinite(rawConfidence)) return null;
  const confidence = Math.min(1, Math.max(0, rawConfidence > 1 ? rawConfidence / 100 : rawConfidence));
  if (!dishName || grams === null || calories === null || protein === null || carbs === null || fat === null) {
    return null;
  }
  return {
    dishName,
    nameEn: cleanText(raw.nameEn, 120) || undefined,
    grams: Math.round(grams),
    calories: Math.round(calories),
    protein: Math.round(protein * 10) / 10,
    carbs: Math.round(carbs * 10) / 10,
    fat: Math.round(fat * 10) / 10,
    confidence: Math.round(confidence * 100) / 100,
    note: cleanText(raw.note, 300) || undefined,
  };
}

async function analyzeWithGemini(apiKey, image) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent`;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [{ text: PROMPT }, { inline_data: { mime_type: image.mimeType, data: image.base64 } }],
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
    const configured = Boolean(process.env.GEMINI_API_KEY);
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

  const identity = await resolveRateKey(request, context);
  if (identity.error === 'unauthorized') {
    return json(401, {
      ok: false,
      code: 'unauthorized',
      error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Đăng nhập lại rồi gửi ảnh.',
    });
  }

  const decision = limiter.check(identity.key);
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
    body = await request.json();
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
    return json(413, { ok: false, code: 'invalid', error: 'Ảnh quá lớn. Chọn ảnh nhỏ hơn 8 MB.' });
  }

  try {
    const result = await analyzeWithGemini(process.env.GEMINI_API_KEY, image);
    return json(result.status, result.body);
  } catch (error) {
    console.error('Gemini vision request failed', error?.name || 'error');
    return json(502, { ok: false, code: 'upstream', error: 'Không gọi được dịch vụ AI. Kiểm tra mạng rồi thử lại.' });
  }
};
