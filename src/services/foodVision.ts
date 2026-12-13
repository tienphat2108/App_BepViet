import { getCloudClient, isCloudConfigured } from './cloudSync';

export type FoodVisionMode = 'meal' | 'pantry' | 'receipt';

export interface FoodVisionDetectedItem {
  name: string;
  grams?: number;
  calories?: number;
  protein?: number;
  carbs?: number;
  fat?: number;
  fiber?: number;
  priceVnd?: number;
}

export interface FoodVisionAnalysis {
  dishName: string;
  nameEn?: string;
  grams: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber?: number;
  confidence: number;
  note?: string;
  items?: FoodVisionDetectedItem[];
}

export type FoodVisionErrorCode =
  | 'not_configured'
  | 'invalid'
  | 'upstream'
  | 'network'
  | 'timeout'
  | 'server'
  | 'unauthorized'
  | 'rate_limited';

export class FoodVisionError extends Error {
  code: FoodVisionErrorCode;

  constructor(code: FoodVisionErrorCode, message: string) {
    super(message);
    this.name = 'FoodVisionError';
    this.code = code;
  }
}

export interface FoodVisionStatus {
  configured: boolean;
  model?: string;
}

const ENDPOINT =
  ((import.meta.env.VITE_FOOD_VISION_URL as string | undefined) || '').trim() || '/api/analyze-food';

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_FILE_BYTES = 15 * 1024 * 1024;
const MAX_DATA_URL_CHARS = 8_000_000;
const MAX_IMAGE_SIDE = 1280;

export function foodVisionEndpoint(): string {
  return ENDPOINT;
}

export async function fetchFoodVisionStatus(): Promise<FoodVisionStatus> {
  try {
    const response = await fetch(ENDPOINT, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) return { configured: false };
    const payload = (await response.json()) as { configured?: unknown; model?: unknown };
    return {
      configured: payload?.configured === true,
      model: typeof payload?.model === 'string' ? payload.model : undefined,
    };
  } catch {
    return { configured: false };
  }
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new FoodVisionError('invalid', 'Không đọc được tệp ảnh. Thử ảnh khác.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('image'));
    image.src = dataUrl;
  });
}

async function downscale(dataUrl: string): Promise<string> {
  let image: HTMLImageElement;
  try {
    image = await loadImage(dataUrl);
  } catch {
    throw new FoodVisionError('invalid', 'Không đọc được ảnh này. Thử ảnh JPG hoặc PNG khác.');
  }
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  if (!width || !height) {
    throw new FoodVisionError('invalid', 'Ảnh không có kích thước hợp lệ. Thử ảnh khác.');
  }
  const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(width, height));

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext('2d');
  if (!context) {
    throw new FoodVisionError('invalid', 'Không xử lý được ảnh trên thiết bị này.');
  }
  // Luôn vẽ lại để gỡ EXIF/GPS và mọi siêu dữ liệu trước khi gửi ra ngoài.
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.82);
}

/** Đọc ảnh người dùng chọn, kiểm tra định dạng/kích thước rồi thu nhỏ trước khi gửi. */
export async function prepareFoodImage(file: File): Promise<string> {
  if (!ALLOWED_MIME_TYPES.includes((file.type || '').toLowerCase())) {
    throw new FoodVisionError('invalid', 'Chỉ nhận ảnh JPG, PNG hoặc WEBP.');
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new FoodVisionError('invalid', 'Ảnh quá lớn (tối đa 15 MB). Chọn ảnh nhỏ hơn.');
  }
  const raw = await readFileAsDataUrl(file);
  const compact = await downscale(raw);
  if (compact.length > MAX_DATA_URL_CHARS) {
    throw new FoodVisionError('invalid', 'Ảnh vẫn quá lớn sau khi nén. Thử ảnh khác.');
  }
  return compact;
}

/** Gửi kèm token Supabase khi có phiên đăng nhập để endpoint máy chủ xác thực và giới hạn theo user. */
async function cloudAccessToken(): Promise<string | null> {
  if (!isCloudConfigured) return null;
  try {
    const supabase = await getCloudClient();
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  } catch {
    return null;
  }
}

export async function analyzeFoodPhoto(
  dataUrl: string,
  consent: boolean,
  mode: FoodVisionMode = 'meal',
): Promise<FoodVisionAnalysis> {
  if (!consent) {
    throw new FoodVisionError('invalid', 'Bạn cần tích ô đồng ý trước khi gửi ảnh.');
  }
  const token = await cloudAccessToken();
  const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  let response: Response;
  try {
    response = await fetch(ENDPOINT, {
      method: 'POST',
      headers,
      body: JSON.stringify({ image: dataUrl, consent: true, mode }),
      signal: AbortSignal.timeout(45000),
    });
  } catch (error) {
    if ((error as Error)?.name === 'TimeoutError') {
      throw new FoodVisionError('timeout', 'Phân tích ảnh quá lâu. Kiểm tra mạng rồi thử lại.');
    }
    throw new FoodVisionError('network', 'Không kết nối được dịch vụ phân tích ảnh.');
  }

  const payload = (await response.json().catch(() => null)) as
    | { ok?: boolean; code?: string; error?: string; analysis?: FoodVisionAnalysis }
    | null;

  if (!response.ok || payload?.ok !== true || !payload.analysis) {
    const code = (payload?.code as FoodVisionErrorCode | undefined) || 'server';
    const fallback =
      response.status === 503
        ? 'Tính năng nhận diện ảnh tự động hiện chưa bật. Bạn vẫn có thể chọn món để tính calo.'
        : 'Không phân tích được ảnh này. Thử ảnh rõ hơn hoặc chọn món thủ công.';
    throw new FoodVisionError(code, payload?.error || fallback);
  }

  return payload.analysis;
}
