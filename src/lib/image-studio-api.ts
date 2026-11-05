/**
 * Gọi cổng tạo ảnh revidapi.com/v1.
 *
 * Không truyền api key từ trình duyệt: cổng nhận thẳng phiên đăng nhập Supabase
 * và tự tra ra tài khoản. Một email — một số dư — một api key, dùng chung cho
 * cả dashboard lẫn lúc khách gọi từ code.
 */
import { supabase } from './supabase';

const BASE = import.meta.env.VITE_IMAGE_API_BASE || '/v1';

/**
 * Một bậc giá của model ảnh — kích thước và/hoặc chất lượng, kèm giá THẬT
 * của bậc đó.
 *
 * Model bán qua nguồn ai có nhiều bậc với mức giá khác nhau.
 * Cổng BẮT BUỘC khai bậc trước khi tạo — không khai thì trả
 * 400 kèm danh sách bậc, chứ không tự đoán rồi trừ tiền bậc đắt.
 */
export interface BacGia {
  size: string | null;      // '1k' | '2k' | '3k' | '4k' | null
  quality: string | null;   // 'low' | 'medium' | 'high' | null
  credits: number;
}

export interface StudioModel {
  id: string;
  label: string;
  credits: number;
  price_vnd: number;
  available: boolean;
  accepts_references: boolean;
  max_reference_images: number;
  default_size: string | null;
  max_edge: number | null;
  supports_aspect_ratio: boolean;
  aspect_ratios: string[];
  frame: string | null;
  channel: 'api' | 'pool';
  aspect_exact: boolean;
  aspect_follows_reference: boolean;
  unavailable_reason?: string;
  /** Có nhiều bậc thì phải chọn một; model một mức không có trường này. */
  pricing?: BacGia[];
  credits_max?: number;
}

export interface StudioHealth {
  slots_total: number;
  slots_free: number;
  models_enabled: number;
}

export interface StudioAccount {
  email: string;
  api_key: string;
  credits: number;
  value_vnd: number;
  vnd_per_credit: number;
  max_reference_images: number;
  rate_per_minute: number;
  rate_concurrent: number;
}

export interface GenerateResult {
  model: string;
  /**
   * Cổng MẶC ĐỊNH trả `url`, chỉ trả `b64_json` khi request xin rõ
   * `response_format: "b64_json"` — để khỏi nhét 350 KB base64 vào phản hồi.
   * Bản trước chỉ đọc `b64_json` nên nhận `undefined`, ghép thành
   * `data:image/png;base64,undefined` và ảnh vỡ, dù đã trừ tiền và tạo xong.
   */
  url?: string;
  b64?: string;
  creditsCharged: number;
  creditsRemaining: number;
  seconds: number;
}

async function authHeader(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Phiên đăng nhập đã hết hạn. Đăng nhập lại giúp mình.');
  return { Authorization: `Bearer ${token}` };
}

/** Bóc thông điệp lỗi của cổng; nó luôn trả `{error:{message}}` kiểu OpenAI. */
async function unwrap(res: Response) {
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(body?.error?.message || `Cổng trả lỗi ${res.status}`);
  }
  return body;
}

export async function listModels(): Promise<StudioModel[]> {
  const res = await fetch(`${BASE}/models`, { cache: 'no-store' });
  // `/v1/models` liệt kê CẢ model ngôn ngữ lẫn model ảnh, vì công cụ lập trình
  // theo chuẩn OpenAI gọi đúng đường này để lấy danh sách model. Trang tạo ảnh
  // chỉ dùng phần ảnh — model chat không có `price_vnd`, và render nó ra đây
  // làm cả trang chết ở `price_vnd.toLocaleString()`.
  const ds = ((await unwrap(res)).data ?? []) as StudioModel[];
  // Bỏ model ngôn ngữ (không có `price_vnd`, render ra là cả trang chết), và
  // bỏ luôn model đang tắt: bày một cái không bấm được kèm dòng chữ đỏ chỉ làm
  // danh sách dài ra và khiến khách tưởng dịch vụ đang hỏng.
  return ds.filter((m) => (m as { kind?: string }).kind !== 'chat' && m.available);
}

export async function getHealth(): Promise<StudioHealth> {
  return (await unwrap(await fetch(`${BASE}/health`))) as StudioHealth;
}

export async function getAccount(): Promise<StudioAccount> {
  const res = await fetch(`${BASE}/account`, { headers: await authHeader() });
  return (await unwrap(res)) as StudioAccount;
}

export async function generate(input: {
  model: string;
  prompt: string;
  expectedCredits?: number;
  aspectRatio?: string;
  referenceImages?: string[];
  /** Bậc kích thước ('1k'…'4k'). Bắt buộc với model nhiều bậc. */
  size?: string;
  /** Bậc chất lượng ('low'|'medium'|'high'). Bắt buộc với model nhiều bậc. */
  quality?: string;
}): Promise<GenerateResult> {
  const res = await fetch(`${BASE}/images/generations`, {
    method: 'POST',
    headers: { ...(await authHeader()), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: input.model,
      prompt: input.prompt,
      ...(input.expectedCredits !== undefined ? { expected_credits: input.expectedCredits } : {}),
      ...(input.aspectRatio ? { aspect_ratio: input.aspectRatio } : {}),
      ...(input.size ? { size: input.size } : {}),
      ...(input.quality ? { quality: input.quality } : {}),
      ...(input.referenceImages?.length ? { reference_images: input.referenceImages } : {}),
    }),
  });
  const body = await unwrap(res);
  const anh = body.data?.[0] ?? {};
  if (!anh.url && !anh.b64_json) {
    throw new Error('Nguồn không trả về ảnh. Credit của lệnh hỏng sẽ được hoàn.');
  }
  return {
    model: body.model,
    url: anh.url,
    b64: anh.b64_json,
    creditsCharged: body.usage.credits_charged,
    creditsRemaining: body.usage.credits_remaining,
    seconds: body.usage.seconds,
  };
}

/**
 * Đọc tệp thành data URI để gửi làm ảnh tham chiếu.
 *
 * Ảnh gốc từ máy ảnh có thể nặng vài chục MB; base64 còn phình thêm 33%. Thu nhỏ
 * cạnh dài về 1024 trước khi gửi — model tham chiếu bố cục và màu, không cần
 * độ phân giải gốc, mà request nhẹ đi hàng chục lần.
 */
export function fileToDataUri(file: File, maxEdge = 1024): Promise<{ dataUri: string; w: number; h: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Không đọc được tệp ${file.name}`));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error(`${file.name} không phải ảnh đọc được`));
      img.onload = () => {
        const scale = Math.min(1, maxEdge / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve({ dataUri: String(reader.result), w: img.width, h: img.height });
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve({ dataUri: canvas.toDataURL('image/jpeg', 0.9), w: canvas.width, h: canvas.height });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
