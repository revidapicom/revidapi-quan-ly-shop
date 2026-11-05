/**
 * Gọi cổng chat revidapi.com/v1.
 *
 * Streaming đọc bằng `fetch` + `ReadableStream` chứ không dùng `EventSource`:
 * EventSource chỉ làm được GET và không gắn được header `Authorization`, mà
 * cổng thì cần phiên đăng nhập.
 */
import { supabase } from './supabase';

const BASE = import.meta.env.VITE_IMAGE_API_BASE || '/v1';

export interface ChatModel {
  id: string;
  label: string;
  note: string;
  vendor: string;
  credits_in_per_m: number;
  credits_out_per_m: number;
  /** Đọc lại từ cache — rẻ hơn token tươi nhiều lần. `null` khi nguồn không khai. */
  credits_cache_per_m?: number | null;
  /** Ghi vào cache, thu một lần cho mỗi khối được ghim. */
  credits_cache_write_per_m?: number | null;
  vnd_cache_write_per_m?: number | null;
  vnd_cache_per_m?: number | null;
  usd_cache_per_m?: number | null;
  credits_typical_turn: number;
  /** Model nhìn được ảnh. Cổng đọc cờ này từ khai báo của nguồn. */
  nhin_anh?: boolean;
  doc_tep?: boolean;
  nghe_tieng?: boolean;
  suy_luan?: boolean;
  goi_ham?: boolean;
  /** Độ dài ngữ cảnh nguồn công bố, ví dụ "1M". */
  ngu_canh?: string | null;
  /** Model dùng thử — không trừ credit. */
  free?: boolean;
  /** Giá bán quy ra đô-la cho mỗi triệu token. */
  usd_in_per_m?: number;
  usd_out_per_m?: number;
  /** Giá bán quy thẳng ra VND cho mỗi triệu token — hiện cạnh $ trên bảng giá. */
  vnd_in_per_m?: number;
  vnd_out_per_m?: number;
  /** Giá niêm yết của chính hãng, để khách đối chiếu. */
  usd_hang_per_m?: number;
  /** Giá bán bằng bao nhiêu phần trăm giá hãng. */
  phan_tram_gia_hang?: number | null;
}

export interface ChatCatalog {
  /** Cổng đặt vào đây khi không lấy được bảng giá từ nguồn. */
  note?: string | null;
  data: ChatModel[];
  vnd_per_credit: number;
  min_credits: number;
  groups_ready: string[];
  groups_missing: string[];
  /** Tổng số lượt hỏi miễn phí mỗi tài khoản được dùng. */
  free_total?: number;
}

/** Một mảnh nội dung theo chuẩn OpenAI. Tin nhắn chỉ có chữ thì `content` là
 *  chuỗi như cũ; có ảnh kèm thì thành mảng nhiều mảnh. Giữ cả hai dạng để
 *  không phải sửa mọi chỗ đang gửi chuỗi. */
export type Manh =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

/** Vai `system` chỉ dùng cho chỉ dẫn do GIAO DIỆN chèn (xem `NGAN_GON` bên
 *  dưới) hoặc do người dùng tự đặt. Nó không bao giờ hiện ra trong khung chat —
 *  phần hiển thị chỉ lọc `user` và `assistant`. */
export type Msg = { role: 'user' | 'assistant' | 'system'; content: string | Manh[] };

/** Rút phần chữ ra khỏi tin nhắn, bỏ qua ảnh — dùng để hiển thị và đo độ dài. */
export function chuCua(m: Msg): string {
  if (typeof m.content === 'string') return m.content;
  return m.content.filter((x) => x.type === 'text').map((x) => (x as { text: string }).text).join('\n');
}

/** Các ảnh đính kèm trong một tin nhắn. */
export function anhCua(m: Msg): string[] {
  if (typeof m.content === 'string') return [];
  return m.content
    .filter((x) => x.type === 'image_url')
    .map((x) => (x as { image_url: { url: string } }).image_url.url);
}

async function authHeader(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  // Chỉ `vite dev` chưa đăng nhập: dùng khoá thử trong .env.development.local (bản build không có).
  if (!token && import.meta.env.DEV && import.meta.env.VITE_DEV_KHOA) return { 'x-api-key': import.meta.env.VITE_DEV_KHOA };
  if (!token) throw new Error('Phiên đăng nhập đã hết hạn. Đăng nhập lại giúp mình.');
  return { Authorization: `Bearer ${token}` };
}

export async function listChatModels(): Promise<ChatCatalog> {
  const res = await fetch(`${BASE}/chat/models`);
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error?.message || `Cổng trả lỗi ${res.status}`);
  return body as ChatCatalog;
}

/**
 * Gửi một lượt chat và nhận chữ về dần.
 *
 * `onDelta` được gọi mỗi mảnh chữ. Trả về toàn bộ câu trả lời khi xong.
 * `signal` để người dùng bấm dừng giữa chừng — nguồn vẫn tính phần đã sinh ra,
 * nên cổng vẫn trừ đúng phần đó, không phải trừ cả lượt.
 */
/**
 * Chỉ dẫn ngắn gọn cho ô chat trên web.
 *
 * Model mặc định trả lời dài: chia mục, danh sách lồng nhau, rồi kết bằng một
 * đoạn tóm tắt lại đúng thứ vừa nói. Trong ô chat hẹp thì đọc mệt, và khách
 * trả tiền theo TOKEN RA nên dài là đắt thật chứ không chỉ phiền.
 *
 * Chèn ở phía client chứ KHÔNG ở cổng: khách gọi bằng API tự viết chỉ dẫn của
 * họ, mình không được chèn gì vào đó. Đây là lựa chọn của GIAO DIỆN, không phải
 * luật của dịch vụ.
 *
 * Không chèn nếu người dùng đã tự đặt chỉ dẫn — lời họ viết thắng lời mình.
 */
const NGAN_GON =
  'Trả lời ngắn và thẳng vào việc. Không mở đầu bằng câu dẫn, không kết bằng '
  + 'đoạn tóm tắt lại thứ vừa nói. Chỉ dùng tiêu đề và danh sách khi nội dung '
  + 'thật sự có nhiều mục ngang hàng; câu hỏi đơn giản thì trả lời bằng một hai '
  + 'đoạn văn. Trả lời bằng tiếng Việt trừ khi người hỏi dùng ngôn ngữ khác.';

export async function streamChat(
  model: string,
  messages: Msg[],
  onDelta: (text: string) => void,
  signal?: AbortSignal
): Promise<string> {
  const coSan = messages.some((m) => m.role === 'system');
  const guiDi: Msg[] = coSan
    ? messages
    : [{ role: 'system', content: NGAN_GON }, ...messages];

  const res = await fetch(`${BASE}/chat/completions`, {
    method: 'POST',
    signal,
    headers: { ...(await authHeader()), 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, messages: guiDi, stream: true }),
  });

  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error?.message || `Cổng trả lỗi ${res.status}`);
  }
  if (!res.body) throw new Error('Trình duyệt không đọc được luồng dữ liệu');

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let full = '';

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    // SSE ngăn nhau bằng dòng trống; giữ phần dư lại cho vòng sau vì một gói
    // có thể bị cắt giữa chừng giữa hai lần đọc.
    const parts = buffer.split('\n');
    buffer = parts.pop() ?? '';
    for (const line of parts) {
      if (!line.startsWith('data: ')) continue;
      const payload = line.slice(6).trim();
      if (!payload || payload === '[DONE]') continue;
      try {
        const delta = JSON.parse(payload)?.choices?.[0]?.delta?.content;
        if (typeof delta === 'string' && delta) { full += delta; onDelta(delta); }
      } catch {
        /* gói lỗi lẻ không nên làm hỏng cả luồng */
      }
    }
  }
  return full;
}

// Mốc auto-compact gắn theo api key (02/10/2026). null = mặc định của bộ cài.
export interface CompactKhoa { claude: number | null; codex: number | null; tro_ly?: number | null }

export async function layCompact(): Promise<CompactKhoa> {
  const res = await fetch(`${BASE}/account/compact`, { headers: await authHeader() });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error?.message || `HTTP ${res.status}`);
  return { claude: body?.claude ?? null, codex: body?.codex ?? null };
}

export async function luuCompact(gt: Partial<CompactKhoa>): Promise<CompactKhoa> {
  const res = await fetch(`${BASE}/account/compact`, {
    method: 'POST',
    headers: { ...(await authHeader()), 'content-type': 'application/json' },
    body: JSON.stringify(gt),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error?.message || `HTTP ${res.status}`);
  return { claude: body?.claude ?? null, codex: body?.codex ?? null };
}

// Trần chi tiêu ngày gắn theo api key (17/10/2026): cổng chặn trước khi gọi nguồn
// khi tổng tiêu trong ngày (giờ VN) chạm trần. null = không giới hạn.
export interface TranNgay { ngay: number | null; da_tieu_hom_nay: number; con_lai_hom_nay: number | null }

export async function layTranNgay(): Promise<TranNgay> {
  const res = await fetch(`${BASE}/account/spend-limit`, { headers: await authHeader() });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error?.message || `HTTP ${res.status}`);
  return body as TranNgay;
}

export async function luuTranNgay(ngay: number | null): Promise<TranNgay> {
  const res = await fetch(`${BASE}/account/spend-limit`, {
    method: 'POST',
    headers: { ...(await authHeader()), 'content-type': 'application/json' },
    body: JSON.stringify({ ngay }),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error?.message || `HTTP ${res.status}`);
  return body as TranNgay;
}
