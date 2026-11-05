/**
 * TTS thu phí cho dashboard/tts. Khác trang free /text-to-speech/: trang này
 * gọi /api/v1/tts KHÔNG kèm cờ studio-free nên server TRỪ CREDIT (15/1000 ký
 * tự cho giọng cao cấp). Server tự phân giải voice_id số -> engine + giọng +
 * giá, nên frontend không cần biết nguồn.
 *
 * Xác thực bằng API key của tài khoản (như trang tạo ảnh/video), đọc từ
 * `profiles` bằng phiên đăng nhập — xem `layKhoaTaiKhoan`.
 */
import { supabase } from './supabase';
import { ensureUserProfile } from './createProfile';

const TTS_BASE = import.meta.env.VITE_TTS_API_BASE || 'https://tts.revidapi.com';

export interface TtsVoice {
  id: number;
  display_name: string;
  gender: string;
  language: string;
  description?: string;
}

export interface VoiceMeta {
  id: number;
  name: string;
  tags: string[];
  region: string;
  gender: string;
  desc: string;
  sample: string | null;   // đường proxy nghe thử (đã ẩn nguồn) hoặc null
}

export const TTS_HOST = TTS_BASE;

/** Catalog giọng cao cấp cho thư viện: tên gọn, tags, miền, mô tả, mẫu nghe thử. */
export async function listVoiceMeta(): Promise<VoiceMeta[]> {
  const res = await fetch(`${TTS_BASE}/api/v1/voice-library`);
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error?.message || `Không tải được thư viện giọng (${res.status})`);
  return (body?.voices ?? []) as VoiceMeta[];
}

export interface TtsResult {
  audioUrl: string;       // data: URI phát/tải được
  creditsCharged?: number;
  creditsRemaining?: number;
}

export async function layApiKey(): Promise<string> {
  return layKhoaTaiKhoan();
}

/** Lấy api_key của tài khoản đang đăng nhập, tự vá hồ sơ thiếu rồi thử lại.
 *
 * Đọc thẳng `profiles.api_key` bằng phiên đăng nhập (RLS cho phép chủ đọc hàng
 * của mình) — đúng đường ô Khoá API, KetNoiApp, MediaApiPlayground đang dùng.
 * KHÔNG lấy qua `/v1/account`: từ 29/09/2026 cổng che khoá thành `sk_xxxx…abcd`;
 * dấu `…` (U+2026) nằm trong header làm `fetch` ném "String contains non
 * ISO-8859-1 code point" — trang giọng đọc, tạo video, lồng tiếng cùng chết.
 *
 * Hồ sơ tạo lúc đăng ký và bước đó có thể hỏng, nên thiếu hàng/thiếu khoá thì gọi
 * `ensureUserProfile` (an toàn khi gọi lặp: đọc trước, chỉ tạo khi thiếu) rồi đọc
 * lại đúng một lần. Đo 09/09/2026 trên tài khoản khách thật.
 */
export async function layKhoaTaiKhoan(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const nguoi = data.session?.user;
  if (!nguoi && import.meta.env.DEV && import.meta.env.VITE_DEV_KHOA) return import.meta.env.VITE_DEV_KHOA;
  if (!nguoi) throw new Error('Phiên đăng nhập đã hết hạn. Đăng nhập lại giúp mình.');

  const doc = async () => {
    const { data: hang } = await supabase
      .from('profiles').select('api_key').eq('user_id', nguoi.id).maybeSingle();
    const khoa = typeof hang?.api_key === 'string' ? hang.api_key.trim() : '';
    // Chỉ nhận khoá gửi được qua header — chặn tái diễn kiểu khoá bị che.
    return /^[\x21-\x7e]+$/.test(khoa) ? khoa : '';
  };

  const lan1 = await doc();
  if (lan1) return lan1;

  const vá = await ensureUserProfile({ id: nguoi.id, email: nguoi.email });
  if (vá.success) {
    const lan2 = await doc();
    if (lan2) return lan2;
  }

  throw new Error(
    'Tài khoản chưa có API key. Mở tab "API Key & Bảng giá" để tạo, '
    + 'hoặc đăng xuất rồi đăng nhập lại. Nếu vẫn lỗi, báo RevidAPI.',
  );
}

/** Danh sách giọng cao cấp (ẩn tên nguồn — dùng nhãn công khai). */
export async function listTtsVoices(): Promise<TtsVoice[]> {
  const res = await fetch(`${TTS_BASE}/api/v1/voices?engine=revidapi-premium`);
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error?.message || `Không tải được giọng (${res.status})`);
  const items = (body?.voices ?? []) as TtsVoice[];
  return items.filter((v) => v && v.id);
}

export interface HistoryItem {
  text_preview?: string;
  characters?: number;
  credits_used?: number;
  voice?: string;
  engine?: string;
  audio_url?: string;
  created_at?: string;
}

/** Lịch sử tạo giọng của tài khoản. */
export async function listHistory(apiKey: string, limit = 50): Promise<HistoryItem[]> {
  const res = await fetch(`${TTS_BASE}/api/v1/history?limit=${limit}`, {
    headers: { 'X-API-Key': apiKey },
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error?.message || `Không tải được lịch sử (${res.status})`);
  return (body?.history ?? []) as HistoryItem[];
}

type PhanHoiLoi = { error?: { message?: string }; detail?: unknown; message?: string } | null;

function cauLoi(body: PhanHoiLoi, status: number): string {
  const d = body?.detail as { message?: string } | string | undefined;
  const msg = body?.error?.message || (typeof d === 'string' ? d : d?.message) || body?.message;
  return msg || `Lỗi ${status}`;
}

/**
 * Tạo giọng đọc qua MỘT endpoint: `POST /v1/text-to-speech` (văn bản hoặc
 * phụ đề) trả `job_id`, rồi hỏi `GET /v1/text-to-speech/{job_id}` tới khi xong.
 *
 * Trước 11/09/2026 trang này gọi hai đường: `/v1/tts` (đồng bộ) cho văn bản và
 * `/v1/srt-to-speech/merge` + `/v1/tts/task` cho phụ đề — hai dạng body, và
 * lệnh curl mẫu trên trang dạy khách đường thứ ba không có trong tài liệu.
 */
export async function taoGiong(input: {
  apiKey: string;
  voiceId: number;
  /** Văn bản thường. Muốn đọc bám timeline phụ đề thì gửi `srt` thay vào. */
  text?: string;
  srt?: string;
  speed?: number;
  /** Báo tiến độ 0–100 để trang hiện thanh chạy. */
  onTienDo?: (phanTram: number) => void;
}): Promise<TtsResult> {
  if (!input.apiKey) throw new Error('Thiếu API key.');
  const speed = input.speed ?? 1.0;
  const than = input.srt
    ? { voice_id: input.voiceId, srt: input.srt, mode: 'timeline', speed }
    : { voice_id: input.voiceId, text: input.text, speed };
  const res = await fetch('/v1/text-to-speech', {
    method: 'POST',
    headers: { 'X-API-Key': input.apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(than),
  });
  const nhan = await res.json().catch(() => null);
  if (!res.ok) throw new Error(cauLoi(nhan, res.status));
  const jobId = nhan?.job_id;
  if (!jobId) throw new Error('Server không trả về job_id.');

  // Đo thật: một câu ngắn ~3 giây, 2 câu phụ đề ~6 giây. Phụ đề tối đa 200
  // câu nên để trần 10 phút, hỏi mỗi 2 giây.
  const han = Date.now() + 10 * 60 * 1000;
  // Nhịp hỏi tăng dần: câu ngắn xong sau ~3 giây, hỏi sớm thì khách thấy kết
  // quả ngay thay vì chờ tròn nhịp 2 giây. Phụ đề dài thì giãn ra cho nhẹ cổng.
  let nhip = 600;
  while (Date.now() < han) {
    await new Promise((r) => setTimeout(r, nhip));
    nhip = Math.min(2000, Math.round(nhip * 1.6));
    const tra = await fetch(`/v1/text-to-speech/${jobId}`, { headers: { 'X-API-Key': input.apiKey } });
    const t = await tra.json().catch(() => null);
    // 404 = máy chủ giọng đọc khởi động lại và mất job; cổng đã hoàn credit.
    if (tra.status === 404) throw new Error(cauLoi(t, 404));
    if (!tra.ok) continue;
    if (typeof t?.progress === 'number') input.onTienDo?.(t.progress);
    if (t?.status === 'failed') throw new Error(t?.message || 'Tạo giọng thất bại.');
    if (t?.status === 'completed') {
      const url = t?.result?.audio_url;
      if (!url) throw new Error('Server không trả về audio.');
      return { audioUrl: url, creditsCharged: nhan?.credits };
    }
  }
  throw new Error('Quá 10 phút chưa xong. Kiểm tra lại ở mục Nhật ký sử dụng.');
}
