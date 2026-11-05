/**
 * Cổng tạo video RevidAPI (Veo / Kling / Grok / Motion Control) qua
 * revidapi.com/v1. Xác thực bằng API key của tài khoản (đọc từ `profiles`, xem `layKhoaTaiKhoan`).
 *
 * Danh mục và giá lấy từ /v1/video/models; không tải được giá thì dừng tạo.
 */
import { layKhoaTaiKhoan } from './tts-studio-api';
import { VND_MOI_CREDIT_NIEM_YET } from './gia-credit';

// Đi qua gateway RevidAPI (/v1): giá và credit được tính phía máy chủ, retry 3x,
// hoàn khi lỗi, chung queue với ảnh — tất cả server-side. Key = api key user.
const BASE = import.meta.env.VITE_VIDEO_API_BASE || '/v1';

export interface PriceRow {
  key?: string;
  credits: number;
  resolution?: string;
  duration?: string | number;
  audio?: boolean;
  server?: string;
  speed?: string;
}

export interface VideoModel {
  id: string;
  ten: string;
  provider: string;               // Google / Kling / Bytedance / Grok / Motion Control
  modes: string[];                // t2v, i2v, motion
  resolutions: string[];
  durations: (string | number)[];
  aspects: string[];
  servers: string[];
  credits_min: number | null;
  credits_max: number | null;
  pricing: PriceRow[];
  audio: boolean;
  kind: 'video' | 'motion';
  perSecond?: boolean;            // giá = giá mỗi giây × số giây (wan-3.0)
}

export interface VideoResult {
  model: string;
  url: string;
  creditsCharged?: number;
  creditsRemaining?: number;
  jobId?: string;
}

// Trích thời lượng (giây) từ config key: "1080p-4s" -> "4", "480p-6-standard" -> "6".
//
// Bản cũ lấy "token số ĐẦU TIÊN" sau khi chặt tiền tố độ phân giải. Với key có kèm
// TÊN model — "veo3.1-omni-1080p-8s", "kling-2.6-720p-10s", "grok-i2v-720p-6s" — nó
// trả về "3", "2", "2" (con số trong tên model); với key chỉ có độ phân giải
// ("veo-720p") nó trả về "720". Ô Thời lượng vì thế bày ra mức không tồn tại, và
// `duration: "3s"`/`"720s"` gửi sang nguồn bị từ chối 400 vì ngoài enum.
// Nay: ưu tiên token CÓ hậu tố "s"; nếu không thì chỉ nhận token là SỐ TRẦN 1-2 chữ
// số (loại "1080p", "4k", "3.1", "2.6") và nằm trong khoảng 1..60 giây.
function durTuKey(key: string): string | undefined {
  const k = String(key || '').toLowerCase();
  const coS = k.match(/(?:^|[-_\s])(\d{1,2})s(?:[-_\s]|$)/);
  if (coS) return coS[1];
  for (const t of k.split(/[-_\s]+/)) {
    if (!/^\d{1,2}$/.test(t)) continue;
    const n = Number(t);
    if (n >= 1 && n <= 60) return t;
  }
  return undefined;
}

// Nhận diện hãng từ id để gom nhóm.
export function providerOf(id: string): string {
  const m = (id || '').toLowerCase();
  if (m.startsWith('veo')) return 'Google';
  if (m.startsWith('kling')) return 'Kling';
  if (m.startsWith('seedance')) return 'Bytedance';
  if (m.startsWith('grok')) return 'Grok';
  if (m.startsWith('happyhorse') || m.startsWith('happy')) return 'Happy Horse';
  if (m.startsWith('motion')) return 'Motion Control';
  return 'Khác';
}

/**
 * Đơn giá KHÁCH trả cho một credit.
 *
 * Bản trước để `149000 / 2000` = 74,5đ và gắn nhãn "vốn" — đó là giá MÌNH mua
 * credit nguồn, không phải giá khách trả, và không được hiện cho khách. Trang
 * tạo video vì thế báo một video 75 credit là "≈ 5.588₫ vốn" trong khi khách
 * thật sự trả 4.202₫. Nay lấy đúng đơn giá niêm yết từ `gia-credit`.
 */
export const VND_PER_CREDIT = VND_MOI_CREDIT_NIEM_YET;

// Tỉ lệ đã hỗ trợ khi catalog không khai; không chứa giá dự phòng.
const KHUNG_HO_TRO: Record<string, string[]> = {
  'veo3.1-lite': ['16:9', '9:16'],
  'veo3.1-fast': ['16:9', '9:16'],
  'veo3.1-omni': ['16:9', '9:16'],
  'grok-i2v': ['9:16', '16:9', '1:1'],
  'kling-2.5-turbo': ['16:9', '9:16'],
  'kling-2.6': ['16:9', '9:16', '1:1'],
  'kling-3.0-video': ['16:9', '9:16', '1:1'],
  'kling-o1-video': ['16:9', '9:16'],
};

// Model mở sẵn khi khách vào trang: RẺ NHẤT trong nhóm đo được là còn chạy.
// Trước đây để `kling-2.6` — 75 credit, và ngày 12/09/2026 nguồn trả
// "Generation failed" cho CẢ bản có tiếng lẫn không tiếng, 3/3 lượt. Khách mở
// trang, bấm tạo, lỗi ngay ở lượt đầu. `veo3.1-lite` 13 credit, 3/3 lượt xong.
// 03/10/2026: veo3.1-lite tạm ẩn (nguồn hỏng 11/14 lượt) → mở sẵn veo3.1-fast.
export const VIDEO_MAC_DINH = 'veo3.1-fast';

// Model tạm ẩn khỏi picker: Kling O1 (giá nguồn quá cao) + Motion Control 2.6/3.0
// (cần studio riêng, giá nguồn chưa ổn). Bỏ khỏi Set này để bật lại.
export const VIDEO_AN = new Set(['kling-o1-video', 'motion-control-2.6', 'motion-control-3.0']);

export async function layApiKey(): Promise<string> {
  return layKhoaTaiKhoan();
}

/** Số dư credit hiện tại. `null` khi không đọc được — trang coi như chưa biết,
 * không chặn khách. Có số dư thì trang báo thiếu tiền TRƯỚC khi bấm tạo: đo
 * 11/09/2026, khách bấm hai lần liền và chỉ nhận 402 sau mỗi lần. */
export async function laySoDu(apiKey: string): Promise<number | null> {
  try {
    const res = await fetch('/v1/account', { headers: authHeader(apiKey) });
    const body = await res.json().catch(() => null);
    return res.ok && typeof body?.credits === 'number' ? body.credits : null;
  } catch {
    return null;
  }
}


function authHeader(apiKey: string): Record<string, string> {
  if (!apiKey) throw new Error('Thiếu API key.');
  return { Authorization: `Bearer ${apiKey}` };
}

async function unwrap(res: Response) {
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error?.message || body?.message || `Cổng lỗi ${res.status}`);
  return body;
}

/** Danh mục video và giá hiện tại; không dùng giá cũ khi API lỗi. */
export async function listVideoModels(apiKey: string): Promise<VideoModel[]> {
  try {
    const res = await fetch(`${BASE}/video/models`, { headers: authHeader(apiKey), cache: 'no-store' });
    const body = await unwrap(res);
    const ds = (body.data ?? body.models ?? (Array.isArray(body) ? body : [])) as Array<Record<string, unknown>>;
    // Nhận diện video linh hoạt: theo type/kind, HOẶC theo tên model (veo/kling/
    // seedance/grok/motion) — vì cổng có thể không gắn field type.
    const vid = ds.filter((x) => {
      const id = String(x.model || x.id || '').toLowerCase();
      const t = String(x.type || x.kind || '').toLowerCase();
      return t === 'video' || t === 'motion' || providerOf(id) !== 'Khác';
    });
    if (vid.length) {
      return vid
        .filter((x) => !String(x.model || x.id).includes('upscale')) // bỏ topaz-upscale (không phải tạo video)
        .filter((x) => !VIDEO_AN.has(String(x.model || x.id)))       // model tạm ẩn
        .map((x) => {
          const id = String(x.model || x.id);
          const pricing = (x.pricing as PriceRow[]) || [];
          // Chuẩn hoá mỗi dòng giá: đảm bảo có duration (grok để trong key).
          const rows: PriceRow[] = pricing.map((p) => ({ ...p, duration: p.duration ?? durTuKey(String(p.key || '')) }));
          // Xếp tăng dần theo SỐ ĐIỂM ẢNH thật, không theo `parseFloat` của chuỗi:
          // parseFloat("4k") = 4 nên 4k từng đứng TRƯỚC 720p trong ô Chất lượng,
          // đẩy bậc đắt nhất lên đầu danh sách (đo trên revidapi.com 12/09/2026).
          const cao = (v: string) => {
            const t = v.toLowerCase();
            if (t.startsWith('4k') || t.startsWith('2160')) return 2160;
            if (t.startsWith('2k') || t.startsWith('1440')) return 1440;
            const n = parseFloat(t);
            return Number.isNaN(n) ? Number.MAX_SAFE_INTEGER : n;
          };
          const uniq = (arr: (string | number | undefined)[]) =>
            [...new Set(arr.filter((v) => v != null).map(String))].sort((a, b) => cao(a) - cao(b) || a.localeCompare(b));
          // Thời lượng chỉ nhận giá trị là SỐ GIÂY 1-2 chữ số. Bản cũ
          // `String(p.duration ?? '')` biến dòng giá không khai duration thành chuỗi
          // RỖNG — chuỗi rỗng vẫn khác null nên LỌT qua `filter` của `uniq`, và ô Thời
          // lượng có thêm một ô trắng: khách bấm không đổi được, còn nếu bộ canh chọn
          // nó thì `duration: ''` là falsy nên key bị bỏ hẳn — nguồn tự chọn số giây.
          const gio = (v: string | number | undefined) => {
            const s = String(v ?? '').replace('s', '').trim();
            return /^\d{1,2}$/.test(s) ? s : undefined;
          };
          // Tỉ lệ khung hình: catalog KHÔNG khai, nhưng bảng tham số nguồn có —
          // `veo3.1-omni` chỉ nhận `9:16` và `16:9` (không có `1:1`). Để `[]` thì
          // trang rơi vào mảng fallback chung và bày `1:1` cho Veo. Lấy từ KHUNG_HO_TRO
          // theo id: đúng cho model đã đo, `[]` (→ fallback ở trang) cho model lạ.
          // Đọc CẢ HAI tên khoá: catalog ảnh của cổng khai `aspect_ratios`
          // (media-models.ts:115, image-studio-api.ts:37) nên `/video/models` rất có
          // thể khai cùng tên đó — chỉ tìm `aspects` thì nguồn có khai cũng bị bỏ qua.
          const khung = (x.aspects ?? x.aspect_ratios) as string[] | undefined;
          return {
            id,
            ten: String(x.name || x.display_name || id),
            provider: providerOf(id),
            modes: (x.modes as string[]) || [],
            resolutions: uniq(rows.map((p) => p.resolution)),
            // Model tính theo giây: cổng chỉ bày mốc 5/10/15 nhưng nhận mọi số giây trong khung.
            durations: x.billing === 'per_second' && x.duration_min != null && x.duration_max != null
              ? Array.from({ length: Number(x.duration_max) - Number(x.duration_min) + 1 }, (_, i) => String(Number(x.duration_min) + i))
              : uniq(rows.map((p) => gio(p.duration))),
            perSecond: x.billing === 'per_second',
            aspects: (khung && khung.length ? khung : KHUNG_HO_TRO[id]) || [],
            servers: (x.servers as string[]) || uniq(rows.map((p) => p.server)),
            credits_min: (x.credits_min as number) ?? null,
            credits_max: (x.credits_max as number) ?? null,
            pricing: rows,
            audio: rows.some((p) => p.audio),
            kind: (x.kind as 'video' | 'motion') || 'video',
          };
        }).sort((a, b) => a.provider.localeCompare(b.provider) || (a.credits_min ?? 0) - (b.credits_min ?? 0));
    }
  } catch {
    throw new Error('Không tải được bảng giá video. Tải lại trang để thử lại; chưa gửi lệnh tạo.');
  }
  throw new Error('Chưa có bảng giá video khả dụng. Vui lòng thử lại sau.');
}

/**
 * Giá cho cấu hình đang chọn — phải khớp ĐÚNG cách cổng tính, không được đoán rẻ.
 *
 * Cổng lấy dòng ĐẮT NHẤT trong nhóm khớp (`chuoi_gia` trong video_resale.py):
 * server nào chạy mức nào cũng không lỗ. Bản trước ở đây dùng `Math.min` nên
 * báo giá thấp hơn số thật bị trừ — khách thấy 60, bị trừ 75, rồi hỏi
 * "trừ credit đi đâu". Lệch tới 1,25 lần ở nhóm có tiếng.
 */
/**
 * Giá THẤP NHẤT của một model — con số đứng sau chữ "Từ" trong danh sách chọn.
 *
 * Vì sao tách khỏi `giaCauHinh`: gọi `giaCauHinh(mo)` không kèm res/dur thì nó
 * trả `Math.max` của MỌI cấu hình — đúng khi khách đã chọn cấu hình (không để
 * họ bị hụt credit), nhưng sai ở danh sách: Veo 3.1 Lite hiện "Từ 100" trong
 * khi bảng giá bắt đầu ở 13 (bản 4k mới là 100). Khách đọc thấy đắt gấp 7 lần
 * thật rồi bỏ đi. Đo trên revidapi.com ngày 12/09/2026.
 */
export function giaThapNhat(mo: VideoModel): number | null {
  if (mo.pricing.length) return Math.min(...mo.pricing.map((p) => p.credits));
  return mo.credits_min;
}

export function giaCauHinh(mo: VideoModel, res?: string, dur?: string | number,
                           audio?: boolean): number | null {
  const norm = (v: unknown) => String(v ?? '').replace('s', '').toLowerCase().trim();
  if (mo.pricing.length) {
    // Bản có tiếng đắt hơn: lọc cả hai chiều, y hệt `_dong_khop` phía cổng.
    let rows = mo.pricing;
    const loc = rows.filter((p) => !!p.audio === !!audio);
    if (loc.length) rows = loc;
    const cùng = rows.filter((p) =>
      (!res || norm(p.resolution) === norm(res)) && (!dur || norm(p.duration) === norm(dur)));
    if (cùng.length) return Math.max(...cùng.map((p) => p.credits));
    if (mo.perSecond && dur) {
      // Suy giá mỗi giây từ một mốc cùng chất lượng — đúng phép cổng tính (giá giây × số giây).
      const moc = rows.find((p) => (!res || norm(p.resolution) === norm(res)) && Number(norm(p.duration)) > 0);
      if (moc) return Math.ceil(moc.credits / Number(norm(moc.duration)) * Number(norm(dur)));
    }
    const byRes = rows.filter((p) => !res || norm(p.resolution) === norm(res));
    if (byRes.length) return Math.max(...byRes.map((p) => p.credits));
    return Math.max(...rows.map((p) => p.credits));
  }
  return mo.credits_min;
}

export async function generateVideo(input: {
  apiKey: string; model: string; prompt: string; imgUrl?: string; expectedCredits?: number;
  duration?: string | number; aspectRatio?: string; resolution?: string; audio?: boolean;
  imageUrls?: string[]; videoUrl?: string; veoMode?: string; serverId?: string; onProgress?: (pct: number, status: string) => void;
}): Promise<VideoResult> {
  const head = { ...authHeader(input.apiKey), 'Content-Type': 'application/json' };
  const body: Record<string, unknown> = { model: input.model, prompt: input.prompt };
  if (input.expectedCredits !== undefined) body.expected_credits = input.expectedCredits;
  if (input.imgUrl) body.img_url = input.imgUrl;
  if (input.imageUrls && input.imageUrls.length) body.image_urls = input.imageUrls;
  if (input.videoUrl) body.video_url = input.videoUrl;
  if (input.duration) body.duration = `${String(input.duration).replace('s', '')}s`;
  if (input.aspectRatio) body.aspect_ratio = input.aspectRatio;
  if (input.resolution) body.resolution = input.resolution;
  // `audio` phải gửi TƯỜNG MINH. Không gửi thì cổng tính giá bản câm, còn
  // nguồn mặc định bật tiếng — hai bên hiểu khác nhau về đúng cái khách trả tiền.
  if (input.audio !== undefined) body.audio = input.audio;
  if (input.veoMode) body.veo_mode = input.veoMode;
  if (input.serverId) body.server_id = input.serverId;

  let response: Response;
  try {
    response = await fetch(`${BASE}/video/generate`, { method: 'POST', headers: head, body: JSON.stringify(body) });
  } catch {
    throw new Error('Mất kết nối khi gửi video. Không gửi lại lệnh trước khi kiểm tra lịch sử video để tránh phát sinh thêm lượt; chưa xác nhận được kết quả và trạng thái credit.');
  }
  const start = await unwrap(response);
  let url: string | undefined = start.url || start.video_url || (typeof start.result === 'string' ? start.result : start.result?.url);
  const cost = start.cost ?? start.usage?.credits_charged;
  const remain = start.balance_remaining ?? start.usage?.credits_remaining;
  const jobId: string | undefined = start.job_id || start.id || start.task_id;
  const errorText = (value: unknown): string => typeof value === 'string' ? value
    : value && typeof value === 'object' && 'message' in value ? String(value.message) : 'Nguồn không tạo được video';
  if (start.status === 'refunded' || start.credits_refunded === true) {
    throw new Error(`${errorText(start.error)}. Credit đã được hoàn${jobId ? `; mã lượt ${jobId}` : ''}.`);
  }
  if (['failed', 'error'].includes(String(start.status))) {
    throw new Error(`${errorText(start.error)}. Xem trạng thái credit trong lịch sử${jobId ? `; mã lượt ${jobId}` : ''}.`);
  }
  if (start.review_required) input.onProgress?.(0, 'Đang đối soát kết quả video');

  if (!url && jobId) {
    const deadline = Date.now() + 300_000;
    while (Date.now() < deadline && !url) {
      await new Promise((r) => setTimeout(r, 3000));
      let data: Record<string, unknown> = {};
      try { data = await unwrap(await fetch(`${BASE}/video/jobs/${jobId}`, { headers: authHeader(input.apiKey) }));
      } catch { continue; }
      const st = String(data.status || '').toLowerCase();
      const res = data.result;
      url = (data.url as string) || (data.video_url as string) || (typeof res === 'string' ? res : (res as { url?: string })?.url);
      if (input.onProgress) input.onProgress(Number(data.progress) || 0, st);
      if (st === 'refunded' || data.credits_refunded === true) throw new Error(`${errorText(data.error)}. Credit đã được hoàn; mã lượt ${jobId}.`);
      if (['failed', 'error'].includes(st)) throw new Error(`Tạo video không thành công: ${errorText(data.error)}. Xem trạng thái credit trong lịch sử; mã lượt ${jobId}.`);
    }
  }
  if (!url) throw new Error(`Video chưa có kết quả xác nhận${jobId ? ` (mã lượt ${jobId})` : ''}. Theo dõi trong lịch sử video; không tạo lại để tránh phát sinh thêm lượt. Credit sẽ được đối soát theo kết quả từ nguồn.`);
  return { model: start.model || input.model, url, creditsCharged: cost, creditsRemaining: remain, jobId };
}

export { fileToDataUri } from './image-studio-api';
