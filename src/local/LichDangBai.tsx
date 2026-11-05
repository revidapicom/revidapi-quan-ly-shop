import { useEffect, useRef, useState } from 'react';
import KhungLocal from './KhungLocal';
import { docHet, homNay, taoId, type SanPham } from '../lib/erp-db';
import { hoiAI } from '../lib/ung-dung';
import { useModels, ChonModel, lop, the } from '../pages/dashboard/ung-dung/CongCuAI';
import { generate, listModels, type StudioModel } from '../lib/image-studio-api';
import { mayChu } from '../lib/dong-bo';
import { docThuMuc, luuBanGhi, xoaBanGhi, type BanGhi } from './ban-ghi';

/**
 * Lịch đăng bài dạng bảng tính: mỗi dòng một bài, tick kênh muốn đăng, duyệt nhiều dòng một lúc.
 * Máy chủ Kênh Chat (dang-bai.mjs) chỉ đăng dòng đã duyệt, đúng giờ, lên đúng các Trang đã tick.
 */
export const THU_MUC_BAI = 'Lịch đăng bài';
type KetQua = Record<string, { id?: string; loi?: string }>;
type TuDong = { bat: boolean; tuDuyet: boolean; soNgay: number; moiNgay: number; gio: string; chuDe: string; kenh: string[] };
type Bai = { luc: number; yTuong?: string; noiDung: string; banRieng?: Record<string, string>; moTaAnh: string; anh?: string; kenh?: string[]; tt: 'nhap' | 'duyet' | 'da-dang' | 'loi'; loi?: string; fbId?: string; ketQua?: KetQua; tao: number };
type Kenh = { ma: string; ten: string; loai: string; prompt?: string; het?: number; dn?: boolean };
/** Kênh không có API cho shop nhỏ: máy mở Chrome thật, chủ đăng nhập một lần, tới giờ máy tự bấm đăng. */
const TRINH_DUYET = ['fbcn', 'tiktok', 'youtube'];
const LOAI: Record<string, { ten: string; icon: string; prompt: string }> = {
  facebook: { ten: 'Fanpage', icon: 'ri-facebook-circle-fill text-[#1877f2]', prompt: 'Bạn viết bài Fanpage cho cửa hàng nhỏ. 60-120 chữ, giọng thân thiện, mở bằng một câu gây chú ý, kết bằng 1 câu hỏi kéo bình luận, 3 hashtag. Không bịa giá hay ưu đãi.' },
  instagram: { ten: 'Instagram (qua Fanpage)', icon: 'ri-instagram-fill text-[#e1306c]', prompt: 'Bạn viết caption Instagram cho cửa hàng nhỏ. 40-90 chữ, câu đầu thật cuốn, xuống dòng thoáng, vài emoji vừa phải, cuối bài 5-8 hashtag liên quan. Không bịa giá hay ưu đãi.' },
  threads: { ten: 'Threads', icon: 'ri-threads-fill', prompt: 'Bạn viết bài Threads: tối đa 450 ký tự, giọng tự nhiên như trò chuyện, một ý chính, có thể kết bằng câu hỏi. Tối đa 1 hashtag.' },
  telegram: { ten: 'Kênh Telegram', icon: 'ri-telegram-fill text-[#229ed9]', prompt: 'Bạn viết tin cho kênh Telegram. Ngắn gọn 40-80 chữ, gạch đầu dòng nếu có nhiều ý, không hashtag, kết bằng lời kêu gọi rõ ràng.' },
  wordpress: { ten: 'Website WordPress', icon: 'ri-wordpress-fill text-[#21759b]', prompt: 'Bạn viết bài blog chuẩn SEO 400-700 chữ. Dòng đầu là tiêu đề (không ký hiệu #), sau đó các đoạn văn cách nhau một dòng trống, có ý chính rõ ràng, kết bằng lời mời liên hệ. Không bịa số liệu.' },
  fbcn: { ten: 'Facebook cá nhân', icon: 'ri-facebook-circle-line text-[#1877f2]', prompt: 'Bạn viết bài Facebook cá nhân của chủ shop. 40-100 chữ, giọng người thật kể chuyện hằng ngày, không văn quảng cáo, tối đa 2 hashtag. Không bịa giá hay ưu đãi.' },
  tiktok: { ten: 'TikTok', icon: 'ri-tiktok-fill', prompt: 'Bạn viết chú thích video TikTok. Dưới 150 chữ, câu đầu móc tò mò, ngắn gọn, 3-5 hashtag xu hướng liên quan. Không bịa giá hay ưu đãi.' },
  youtube: { ten: 'YouTube', icon: 'ri-youtube-fill text-[#ff0000]', prompt: 'Bạn viết cho video YouTube. Dòng đầu là tiêu đề dưới 90 ký tự có từ khoá chính, sau đó mô tả 80-150 chữ, cuối là 3 hashtag. Không bịa số liệu.' },
};
/** Link chia sẻ Google Drive → link ảnh trực tiếp; link khác giữ nguyên. */
const linkAnh = (u: string) => { const id = u.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?.*id=)([\w-]{20,})/)?.[1]; return id ? `https://drive.google.com/thumbnail?id=${id}&sz=w1600` : u.trim(); };
const nut = 'px-3 py-1.5 rounded-lg text-sm font-medium disabled:opacity-50';
const TT = { nhap: ['Nháp', 'bg-amber-100 text-amber-700'], duyet: ['Chờ giờ đăng', 'bg-blue-100 text-blue-700'], 'da-dang': ['Đã đăng', 'bg-emerald-100 text-emerald-700'], loi: ['Lỗi', 'bg-red-100 text-red-700'] } as const;
const sangInput = (t: number) => new Date(t - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
const o = 'border-b border-r border-gray-200 dark:border-gray-700 align-top';

export default function LichDangBai() {
  const m = useModels();
  const [bai, setBai] = useState<BanGhi<Bai>[]>([]);
  const baiRef = useRef(bai); baiRef.current = bai;
  /** Bản mới nhất sau await — tránh đè chữ người dùng gõ trong lúc AI chạy. */
  const moiNhat = (b: BanGhi<Bai>) => baiRef.current.find((x) => x.id === b.id) ?? b;
  const [kenh, setKenh] = useState<Kenh[]>([]);
  const [chon, setChon] = useState<Set<string>>(new Set());
  const [loc, setLoc] = useState<'' | Bai['tt']>('');
  const [td, setTd] = useState<TuDong>({ bat: false, tuDuyet: false, soNgay: 7, moiNgay: 1, gio: '19:00', chuDe: '', kenh: [] });
  const [anhModel, setAnhModel] = useState<StudioModel[]>([]), [mAnh, setMAnh] = useState('');
  const [dang, setDang] = useState(''), [loi, setLoi] = useState('');
  const [xem, setXem] = useState<'lich' | 'ds'>('lich'), [moBai, setMoBai] = useState('');
  const nap = () => docThuMuc<Bai>(THU_MUC_BAI).then((d) => setBai(d.sort((a, b) => a.luc - b.luc)));
  useEffect(() => {
    void nap();
    listModels().then((d) => { setAnhModel(d); setMAnh([...d].sort((a, b) => a.credits - b.credits)[0]?.id || ''); }).catch(() => {});
    mayChu<{ kenhDang?: Kenh[]; cauHinh?: { lichTuDong?: TuDong } }>('/api/trang-thai').then((t) => { setKenh(t.kenhDang || []); if (t.cauHinh?.lichTuDong) setTd((x) => ({ ...x, ...t.cauHinh!.lichTuDong })); }).catch(() => {});
    const t = setInterval(nap, 15e3); return () => clearInterval(t);
  }, []);
  const macDinh = () => kenh.slice(0, 1).map((k) => k.ma);
  const [moi, setMoi] = useState<Record<string, string>>({ loai: 'facebook' }), [boGo, setBoGo] = useState('');
  const pr = (k: Kenh) => k.prompt || LOAI[k.loai]?.prompt || '';
  async function kenhDang(than: Record<string, string>) {
    setLoi(''); setDang('Đang kiểm kênh…');
    try { const r = await mayChu<{ kenhDang: Kenh[] }>('/api/kenh-dang', than); setKenh(r.kenhDang); if (than.loai) setMoi({ loai: than.loai }); setBoGo(''); setDang(''); return true; }
    catch (e) { setLoi((e as Error).message); setDang(''); return false; }
  }
  /** AI viết từ ý tưởng: mỗi kênh đã tick một bản theo system prompt riêng của kênh đó. */
  async function aiViet(b: BanGhi<Bai>) {
    const ds = kenh.filter((k) => (b.kenh || []).includes(k.ma));
    if (!b.yTuong?.trim()) { setLoi('Gõ ý tưởng trước rồi bấm AI viết.'); return; }
    setLoi(''); setDang(`AI đang viết cho ${ds.length || 1} kênh…`);
    try {
      const sp = (await docHet<SanPham>('sanPham')).filter((s) => s.giaBan).slice(0, 25).map((s) => `${s.ten} – ${s.giaBan}đ`).join('\n');
      const ra = await Promise.all((ds.length ? ds : [{ ma: '', ten: '', loai: 'facebook' } as Kenh]).map(async (k) => [k.ma, (await hoiAI(m.model, [
        { role: 'system', content: pr(k) + '\nChỉ trả về bài viết, không giải thích, không markdown.' },
        { role: 'user', content: `Ý tưởng: ${b.yTuong}\nSản phẩm và giá thật (chỉ dùng khi liên quan):\n${sp || '(chưa có)'}` },
      ])).trim()] as const));
      const [dau, ...con] = ra;
      await luu({ ...moiNhat(b), noiDung: dau[1], banRieng: Object.fromEntries(con) });
    } catch (e) { setLoi((e as Error).message); }
    setDang('');
  }

  /** Chế độ AI tự lên lịch chạy trên máy chủ (như bot tự trả lời): ngày nào thiếu bài thì AI viết bù từ hàng hoá + tài liệu Thị trường. */
  async function luuTuDong(v: Partial<TuDong>, chayNgay = false) {
    const moiCf = { ...td, ...v }; setTd(moiCf); setLoi('');
    if (chayNgay) setDang('AI đang lên lịch…');
    try { const r = await mayChu<{ so?: number }>('/api/kenh-dang', { lichTuDong: { ...moiCf, model: m.model, chayNgay } }); if (chayNgay) { await nap(); setDang(r.so ? `Đã thêm ${r.so} bài` : 'Lịch đã đủ bài'); setTimeout(() => setDang(''), 4000); } }
    catch (e) { setLoi((e as Error).message); setDang(''); }
  }

  const luu = (b: BanGhi<Bai>) => luuBanGhi<Bai>(THU_MUC_BAI, { ...b, ten: b.noiDung.split('\n')[0].slice(0, 60) || 'Bài mới' }).then(nap);
  const sua = (b: BanGhi<Bai>, v: Partial<Bai>) => setBai(bai.map((x) => x.id === b.id ? { ...x, ...v } : x));
  const themDong = (luc = Date.now() + 36e5) => luu({ id: taoId(), ten: 'Bài mới', luc, noiDung: '', moTaAnh: '', kenh: macDinh(), tt: 'nhap', tao: Date.now() });
  async function taoAnh(b: BanGhi<Bai>) {
    setLoi(''); setDang('Đang tạo ảnh…');
    try {
      const r = await generate({ model: mAnh, prompt: b.moTaAnh || b.noiDung.slice(0, 200), aspectRatio: '1:1' });
      if (r.url) await luu({ ...moiNhat(b), anh: r.url });
      setDang(`Tạo ảnh xong · trừ ${r.creditsCharged} credit`); setTimeout(() => setDang(''), 4000); return;
    } catch (e) { setLoi((e as Error).message); }
    setDang('');
  }
  async function hangLoat(tt: Bai['tt'] | 'xoa') {
    for (const b of bai.filter((x) => chon.has(x.id) && x.tt !== 'da-dang')) {
      if (tt === 'xoa') await xoaBanGhi(b.id); else await luuBanGhi<Bai>(THU_MUC_BAI, { ...b, tt, loi: '' });
    }
    setChon(new Set()); await nap();
  }

  const hien = bai.filter((b) => !loc || b.tt === loc);
  const giaAnh = anhModel.find((x) => x.id === mAnh)?.credits;
  return (
    <KhungLocal duong="/lich-dang-bai" tieuDe="Lịch đăng bài" icon="ri-calendar-schedule-line"
      mo="Gõ ý tưởng → AI viết bản riêng cho từng kênh theo giọng bạn đặt. Tick kênh, duyệt, đến giờ máy chủ tự đăng.">
      <details className={`${the} p-4 mb-3`} open={!kenh.length}>
        <summary className="cursor-pointer text-sm font-medium">Kênh đăng & giọng AI · {kenh.length} kênh</summary>
        <div className="mt-3 space-y-3">
          {kenh.map((k) => (
            <div key={k.ma} className="grid md:grid-cols-[220px_1fr] gap-2 border-b border-gray-100 dark:border-gray-800 pb-3">
              <div className="text-sm">
                <p className="font-medium flex items-center gap-1.5"><i className={LOAI[k.loai]?.icon} />{k.ten}</p>
                <p className="text-xs text-gray-500">{LOAI[k.loai]?.ten}{k.het ? ` · token tự gia hạn, hạn ${new Date(k.het).toLocaleDateString('vi-VN')}` : ''}
                  {TRINH_DUYET.includes(k.loai) && <> · <span className={k.dn ? 'text-emerald-600' : 'text-amber-600'}>{k.dn ? 'đã đăng nhập' : 'chưa đăng nhập'}</span> · <button type="button" className="text-blue-600" onClick={() => void kenhDang({ dangNhap: k.ma })}>{k.dn ? 'Mở lại Chrome' : 'Đăng nhập'}</button></>}</p>
                {boGo === k.ma
                  ? <span className="text-xs">Gỡ kênh này? <button type="button" className="text-red-600 font-medium" onClick={() => void kenhDang({ xoa: k.ma })}>Gỡ</button> · <button type="button" onClick={() => setBoGo('')}>Thôi</button></span>
                  : <button type="button" className="text-xs text-gray-500 hover:text-red-600" onClick={() => setBoGo(k.ma)}>Gỡ kênh</button>}
              </div>
              <label className="text-xs text-gray-500">System prompt AI cho kênh này
                <textarea rows={3} className={`${lop} mt-1 text-sm`} defaultValue={pr(k)} key={k.ma + (k.prompt || '')}
                  onBlur={(e) => { if (e.target.value.trim() !== pr(k).trim()) void kenhDang({ ma: k.ma, prompt: e.target.value }); }} />
              </label>
            </div>
          ))}
          <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void kenhDang(moi.loai === 'instagram' ? { ...moi, loai: 'facebook' } : moi); }}>
            <label className="text-xs text-gray-500">Thêm kênh
              <select className={`${lop} mt-1 !w-auto`} value={moi.loai} onChange={(e) => setMoi({ loai: e.target.value })}>
                {Object.entries(LOAI).map(([k, v]) => <option key={k} value={k}>{v.ten}</option>)}
              </select>
            </label>
            {(moi.loai === 'facebook' || moi.loai === 'instagram' ? [['appId', 'App ID'], ['appSecret', 'App Secret'], ['token', 'User Access Token']]
              : moi.loai === 'threads' ? [['appSecret', 'Threads App Secret'], ['token', 'Threads Access Token']]
              : TRINH_DUYET.includes(moi.loai) ? [['ten', 'Tên gợi nhớ (VD: TikTok tiệm)']]
              : moi.loai === 'telegram' ? [['chat', '@tenkenh hoặc chat_id'], ['token', 'Bot token (bỏ trống = bot đang trả lời chat)'], ['ten', 'Tên hiển thị (tuỳ chọn)']]
              : [['url', 'https://web-cua-ban.vn'], ['user', 'Tên đăng nhập WP'], ['mk', 'Application Password'], ['ten', 'Tên hiển thị (tuỳ chọn)']]).map(([f, ph]) => (
              <input key={f} className={`${lop} !w-auto flex-1 min-w-[180px] text-sm`} placeholder={ph} value={moi[f] || ''} autoComplete="off"
                type={f === 'token' || f === 'mk' || f === 'appSecret' ? 'password' : 'text'} onChange={(e) => setMoi({ ...moi, [f]: e.target.value })} />
            ))}
            <button type="submit" disabled={!!dang} className={`${nut} bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900`}>{TRINH_DUYET.includes(moi.loai) ? 'Mở Chrome để đăng nhập' : 'Kiểm & lưu'}</button>
          </form>
          <p className="text-xs text-gray-500">Token chỉ lưu trên máy chủ của bạn, không hiện lại ở đây. Fanpage/Instagram: tạo app ở developers.facebook.com, lấy User token ở Graph API Explorer (quyền pages_show_list, pages_manage_posts, instagram_basic, instagram_content_publish) — máy chủ tự đổi sang token Trang không hết hạn và nối luôn Instagram Business gắn với Trang. Instagram bắt buộc có ảnh. Threads: token sống 60 ngày, máy chủ tự gia hạn. Telegram: bot phải là admin kênh. WordPress: Hồ sơ → Application Passwords. Facebook cá nhân, TikTok, YouTube: máy mở Chrome riêng cho kênh, bạn đăng nhập một lần trong cửa sổ đó (máy không lưu mật khẩu), tới giờ máy tự mở và bấm đăng — máy phải đang bật. TikTok cần ảnh hoặc video, YouTube chỉ nhận video (dán link .mp4 vào ô ảnh). Zalo cá nhân không đăng tự động.</p>
        </div>
      </details>

      <div className={`${the} p-3 mb-3 flex flex-wrap items-center gap-2 text-sm`}>
        <div className="inline-flex rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden">
          {([[true, 'AI tự lên lịch'], [false, 'Tự lên lịch']] as const).map(([v, t]) => (
            <button key={t} type="button" onClick={() => void luuTuDong({ bat: v })} className={`px-3 py-1.5 ${td.bat === v ? 'bg-rose-600 text-white' : ''}`}>{t}</button>))}
        </div>
        {td.bat ? <>
          <select className={`${lop} !w-auto`} value={td.soNgay} onChange={(e) => void luuTuDong({ soNgay: +e.target.value })}>{[3, 7, 14, 30].map((x) => <option key={x} value={x}>{x} ngày tới</option>)}</select>
          <select className={`${lop} !w-auto`} value={td.moiNgay} onChange={(e) => void luuTuDong({ moiNgay: +e.target.value })}>{[1, 2, 3].map((x) => <option key={x} value={x}>{x} bài/ngày</option>)}</select>
          <input type="time" className={`${lop} !w-auto`} value={td.gio} onChange={(e) => void luuTuDong({ gio: e.target.value })} />
          <input className={`${lop} !w-48`} defaultValue={td.chuDe} key={td.chuDe} onBlur={(e) => e.target.value !== td.chuDe && void luuTuDong({ chuDe: e.target.value })} placeholder="Chủ đề (tuỳ chọn)" />
          <label className="inline-flex items-center gap-1"><input type="checkbox" checked={td.tuDuyet} onChange={(e) => void luuTuDong({ tuDuyet: e.target.checked })} />Tự duyệt</label>
          <ChonModel {...m} />
          <button type="button" disabled={!!dang} onClick={() => void luuTuDong({}, true)} className="text-rose-600 font-medium">Lên lịch ngay</button>
          <span className="text-xs text-gray-400 w-full">AI viết bù ngày còn trống từ hàng hoá + tài liệu Thị trường, mỗi kênh một bản. {td.tuDuyet ? 'Bài được duyệt sẵn, đến giờ tự đăng.' : 'Bài để nháp, tạo việc "Duyệt bài" trong Công việc.'}</span>
        </> : <span className="text-xs text-gray-400">Bấm + trên lịch để tự thêm bài, hoặc gõ ý tưởng rồi "AI viết".</span>}
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-2">
        <button type="button" onClick={() => void themDong()} className={`${nut} bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900`}><i className="ri-add-line" /> Thêm dòng</button>
        {chon.size > 0 && <>
          <span className="text-sm text-gray-500">{chon.size} dòng:</span>
          <button type="button" onClick={() => void hangLoat('duyet')} className={`${nut} bg-blue-600 text-white`}>Duyệt</button>
          <button type="button" onClick={() => void hangLoat('nhap')} className={`${nut} border border-gray-200 dark:border-gray-700`}>Về nháp</button>
          <button type="button" onClick={() => void hangLoat('xoa')} className={`${nut} text-red-600`}>Xoá</button>
        </>}
        <select className={`${lop} !w-auto ml-auto text-sm`} value={loc} onChange={(e) => setLoc(e.target.value as typeof loc)}>
          <option value="">Tất cả · {bai.length}</option>
          {(Object.keys(TT) as Bai['tt'][]).map((k) => <option key={k} value={k}>{TT[k][0]} · {bai.filter((b) => b.tt === k).length}</option>)}
        </select>
        <div className="flex rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden text-sm">
          {([['lich', 'ri-calendar-line', 'Lịch'], ['ds', 'ri-list-check', 'Danh sách']] as const).map(([k, ic, t]) => (
            <button key={k} type="button" onClick={() => setXem(k)} className={`px-3 py-1.5 ${xem === k ? 'bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900' : ''}`}><i className={ic} /> {t}</button>))}
        </div>
        {dang && <span className="text-sm text-gray-500">{dang}</span>}
        {loi && <span className="text-sm text-red-600">{loi}</span>}
      </div>

      {!kenh.length && <p className="text-sm text-amber-600 mb-2">Chưa có kênh nào — thêm ở mục "Kênh đăng & giọng AI" phía trên.</p>}
      {xem === 'lich' && <LichXem bai={hien} kenh={kenh} onMo={(id) => { setMoBai(id); setXem('ds'); }}
        onThem={(luc) => void themDong(luc).then(() => setXem('ds'))} onDoi={(b, luc) => void luu({ ...b, luc })} />}
      {xem === 'ds' && moBai && <p className="text-xs text-gray-500 mb-1">Đang xem 1 bài · <button type="button" className="text-blue-600" onClick={() => setMoBai('')}>Hiện tất cả</button></p>}
      {xem === 'ds' && <div className="overflow-x-auto rounded-lg border-l border-t border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900">
        <table className="w-full min-w-[900px] text-sm border-separate border-spacing-0">
          <thead className="bg-gray-50 dark:bg-gray-800 text-xs text-gray-500 text-left">
            <tr>
              <th className={`${o} w-8 p-2`}><input type="checkbox" aria-label="Chọn tất cả" checked={!!hien.length && hien.every((b) => chon.has(b.id))}
                onChange={(e) => setChon(new Set(e.target.checked ? hien.map((b) => b.id) : []))} /></th>
              <th className={`${o} p-2 w-44`}>Giờ đăng</th>
              <th className={`${o} p-2`}>Nội dung</th>
              <th className={`${o} p-2 w-36`}>Ảnh</th>
              <th className={`${o} p-2 w-48`}>Kênh đăng</th>
              <th className={`${o} p-2 w-32`}>Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {!hien.length && <tr><td colSpan={6} className={`${o} p-6 text-center text-gray-400`}>Chưa có bài. Bấm "Thêm dòng" hoặc bật "AI tự lên lịch".</td></tr>}
            {hien.filter((b) => !moBai || b.id === moBai).map((b) => {
              const khoa = b.tt === 'da-dang';
              return (
                <tr key={b.id} className={chon.has(b.id) ? 'bg-blue-50/60 dark:bg-blue-500/10' : ''}>
                  <td className={`${o} p-2`}><input type="checkbox" aria-label="Chọn dòng" checked={chon.has(b.id)}
                    onChange={(e) => { const s = new Set(chon); if (e.target.checked) s.add(b.id); else s.delete(b.id); setChon(s); }} /></td>
                  <td className={`${o} p-1`}>
                    <input type="datetime-local" disabled={khoa} value={sangInput(b.luc)} className="w-full bg-transparent p-1 text-xs outline-none focus:ring-2 ring-blue-500 rounded"
                      onChange={(e) => void luu({ ...b, luc: new Date(e.target.value).getTime() })} />
                  </td>
                  <td className={`${o} p-0`}>
                    {!khoa && <div className="flex border-b border-dashed border-gray-200 dark:border-gray-700">
                      <input value={b.yTuong || ''} placeholder="Ý tưởng: VD bánh ít ngọt cho người ăn kiêng" className="flex-1 bg-transparent px-2 py-1.5 text-xs outline-none focus:ring-2 ring-inset ring-blue-500"
                        onChange={(e) => sua(b, { yTuong: e.target.value })} onBlur={() => void luu(b)} />
                      <button type="button" disabled={!!dang} onClick={() => void aiViet(b)} className="px-2 text-xs text-rose-600 font-medium disabled:opacity-50 whitespace-nowrap">AI viết</button>
                    </div>}
                    {!!Object.keys(b.banRieng || {}).length && <p className="px-2 pt-1 text-[11px] text-gray-400">{kenh.find((k) => (b.kenh || [])[0] === k.ma)?.ten || 'Bản chính'}</p>}
                    <textarea rows={3} disabled={khoa} value={b.noiDung} placeholder="Gõ nội dung bài…"
                      className="w-full min-h-[72px] bg-transparent p-2 outline-none focus:ring-2 ring-inset ring-blue-500 resize-y"
                      onChange={(e) => sua(b, { noiDung: e.target.value })} onBlur={() => void luu(b)} />
                    {Object.entries(b.banRieng || {}).filter(([ma]) => (b.kenh || []).includes(ma)).map(([ma, v]) => (
                      <div key={ma} className="border-t border-dashed border-gray-200 dark:border-gray-700">
                        <p className="px-2 pt-1 text-[11px] text-gray-400">Bản cho {kenh.find((k) => k.ma === ma)?.ten || ma}</p>
                        <textarea rows={3} disabled={khoa} value={v} className="w-full min-h-[60px] bg-transparent p-2 outline-none focus:ring-2 ring-inset ring-blue-500 resize-y"
                          onChange={(e) => sua(b, { banRieng: { ...b.banRieng, [ma]: e.target.value } })} onBlur={() => void luu(b)} />
                      </div>
                    ))}
                  </td>
                  <td className={`${o} p-2`}>
                    {b.anh ? <a href={b.anh} target="_blank" rel="noreferrer"><img src={b.anh} alt="" className="w-16 h-16 object-cover rounded" /></a> : null}
                    {!khoa && <input placeholder="Dán link ảnh / video / Drive" className="w-full mt-1 bg-transparent border border-gray-200 dark:border-gray-700 rounded px-1.5 py-1 text-xs outline-none focus:ring-2 ring-blue-500"
                      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                      onBlur={(e) => { const v = e.target.value.trim(); if (/^https?:\/\//.test(v)) { e.target.value = ''; void luu({ ...b, anh: linkAnh(v) }); } }} />}
                    {!khoa && <div className="flex flex-col gap-1 mt-1 text-xs">
                      <button type="button" disabled={!!dang || !mAnh} onClick={() => void taoAnh(b)} className="text-left text-rose-600 disabled:opacity-50">{b.anh ? 'Tạo lại' : 'Tạo ảnh'} · {giaAnh ?? '?'} cr</button>
                      {b.anh && <button type="button" onClick={() => void luu({ ...b, anh: '' })} className="text-left text-gray-500">Bỏ ảnh</button>}
                    </div>}
                  </td>
                  <td className={`${o} p-2`}>
                    <div className="flex flex-col gap-1">
                      {kenh.map((k) => (
                        <label key={k.ma} className="flex items-center gap-1.5 text-xs">
                          <input type="checkbox" disabled={khoa} checked={(b.kenh || []).includes(k.ma)}
                            onChange={(e) => void luu({ ...b, kenh: e.target.checked ? [...(b.kenh || []), k.ma] : (b.kenh || []).filter((x) => x !== k.ma) })} />
                          <i className={LOAI[k.loai]?.icon} /><span className="truncate">{k.ten}</span>
                          {b.ketQua?.[k.ma]?.id && <i className="ri-check-line text-emerald-600" title="Đã lên Trang này" />}
                        </label>
                      ))}
                      {!kenh.length && <span className="text-xs text-gray-400">—</span>}
                    </div>
                  </td>
                  <td className={`${o} p-2`}>
                    <span className={`text-xs px-2 py-0.5 rounded-full ${TT[b.tt][1]}`}>{TT[b.tt][0]}</span>
                    {b.loi && <p className="text-xs text-red-600 mt-1">{b.loi}</p>}
                    {!khoa && <button type="button" className="block mt-1 text-xs text-blue-600 disabled:opacity-40" disabled={b.tt !== 'duyet' && !(b.kenh || []).length}
                      onClick={() => void luu({ ...b, tt: b.tt === 'duyet' ? 'nhap' : 'duyet', loi: '' })}>
                      {b.tt === 'duyet' ? 'Bỏ duyệt' : b.tt === 'loi' ? 'Thử lại' : 'Duyệt'}</button>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>}
      {!!anhModel.length && (
        <label className="inline-block mt-3 text-xs text-gray-500">Model ảnh
          <select className={`${lop} mt-1 !w-auto max-w-full`} value={mAnh} onChange={(e) => setMAnh(e.target.value)}>
            {anhModel.map((x) => <option key={x.id} value={x.id}>{x.label} · {x.credits} credit</option>)}
          </select>
        </label>
      )}
    </KhungLocal>
  );
}

const NGAY = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const dauNgay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const cong = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const cungNgay = (a: Date, b: Date) => dauNgay(a).getTime() === dauNgay(b).getTime();
const dd = (d: Date) => `${d.getDate()}/${d.getMonth() + 1}`;
const VIEN = { nhap: 'border-l-amber-400', duyet: 'border-l-blue-500', 'da-dang': 'border-l-emerald-500', loi: 'border-l-red-500' } as const;

/** Lịch Ngày/Tuần/Tháng: bấm ô trống thêm bài lúc 19:00, kéo thẻ sang ngày khác để dời (giữ giờ). */
function LichXem({ bai, kenh, onMo, onThem, onDoi }: { bai: BanGhi<Bai>[]; kenh: Kenh[]; onMo: (id: string) => void; onThem: (luc: number) => void; onDoi: (b: BanGhi<Bai>, luc: number) => void }) {
  const [che, setChe] = useState<'ngay' | 'tuan' | 'thang'>('tuan');
  const [moc, setMoc] = useState(() => dauNgay(new Date()));
  const [mo, setMo] = useState<Set<string>>(new Set());
  const dauTuan = cong(moc, -((moc.getDay() + 6) % 7));
  const ngay: Date[] = che === 'ngay' ? [moc] : che === 'tuan' ? [...Array(7)].map((_, i) => cong(dauTuan, i)) : (() => {
    const d1 = new Date(moc.getFullYear(), moc.getMonth(), 1); const bd = cong(d1, -((d1.getDay() + 6) % 7));
    const so = Math.ceil(((d1.getDay() + 6) % 7 + new Date(moc.getFullYear(), moc.getMonth() + 1, 0).getDate()) / 7) * 7;
    return [...Array(so)].map((_, i) => cong(bd, i));
  })();
  const buoc = (n: number) => setMoc(che === 'ngay' ? cong(moc, n) : che === 'tuan' ? cong(moc, 7 * n) : new Date(moc.getFullYear(), moc.getMonth() + n, 1));
  const nhan = che === 'thang' ? `Tháng ${moc.getMonth() + 1}/${moc.getFullYear()}` : che === 'ngay' ? `${NGAY[moc.getDay()]}, ${dd(moc)}/${moc.getFullYear()}` : `${dd(ngay[0])} – ${dd(ngay[6])}/${ngay[6].getFullYear()}`;
  const toiDa = che === 'thang' ? 2 : che === 'tuan' ? 4 : 99;
  const homnay = new Date();
  return (
    <div className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900">
      <div className="flex flex-wrap items-center gap-2 p-2 border-b border-gray-200 dark:border-gray-700">
        <button type="button" aria-label="Trước" onClick={() => buoc(-1)} className="w-8 h-8 rounded hover:bg-gray-100 dark:hover:bg-gray-800"><i className="ri-arrow-left-s-line" /></button>
        <button type="button" aria-label="Sau" onClick={() => buoc(1)} className="w-8 h-8 rounded hover:bg-gray-100 dark:hover:bg-gray-800"><i className="ri-arrow-right-s-line" /></button>
        <span className="font-medium text-sm tabular-nums">{nhan}</span>
        <button type="button" onClick={() => setMoc(dauNgay(new Date()))} className="px-3 py-1 rounded-lg border border-gray-200 dark:border-gray-700 text-sm">Hôm nay</button>
        <div className="ml-auto flex rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden text-sm">
          {([['ngay', 'Ngày'], ['tuan', 'Tuần'], ['thang', 'Tháng']] as const).map(([k, t]) => (
            <button key={k} type="button" onClick={() => setChe(k)} className={`px-3 py-1 ${che === k ? 'bg-rose-600 text-white' : ''}`}>{t}</button>))}
        </div>
      </div>
      <div className="overflow-x-auto">
        <div className={`grid ${che === 'ngay' ? 'grid-cols-1' : 'grid-cols-7 min-w-[760px]'}`}>
          {che !== 'ngay' && ngay.slice(0, 7).map((d) => <div key={'h' + d.getDay()} className="px-2 py-1 text-xs text-gray-500 border-b border-r border-gray-100 dark:border-gray-800">{NGAY[d.getDay()]}</div>)}
          {ngay.map((d) => {
            const k = d.toDateString();
            const ds = bai.filter((b) => cungNgay(new Date(b.luc), d)).sort((a, b) => a.luc - b.luc);
            const hienDs = mo.has(k) ? ds : ds.slice(0, toiDa);
            const ngoai = che === 'thang' && d.getMonth() !== moc.getMonth();
            return (
              <div key={k} className={`group border-b border-r border-gray-100 dark:border-gray-800 p-1.5 ${che === 'thang' ? 'min-h-[110px]' : 'min-h-[260px]'} ${ngoai ? 'bg-gray-50/70 dark:bg-gray-800/40' : ''}`}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { const b = bai.find((x) => x.id === e.dataTransfer.getData('text/plain')); if (!b || b.tt === 'da-dang') return; const c = new Date(b.luc); onDoi(b, new Date(d.getFullYear(), d.getMonth(), d.getDate(), c.getHours(), c.getMinutes()).getTime()); }}>
                <div className="flex items-center justify-between mb-1">
                  <span className={`text-xs tabular-nums w-6 h-6 grid place-items-center rounded-full ${cungNgay(d, homnay) ? 'bg-rose-600 text-white' : ngoai ? 'text-gray-400' : 'text-gray-600 dark:text-gray-300'}`}>{d.getDate()}</span>
                  <button type="button" aria-label={`Thêm bài ngày ${dd(d)}`} title="Thêm bài lúc 19:00"
                    onClick={() => onThem(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 19).getTime())}
                    className="text-gray-400 hover:text-rose-600 opacity-60 group-hover:opacity-100"><i className="ri-add-line" /></button>
                </div>
                <div className="space-y-1">
                  {hienDs.map((b) => (
                    <button key={b.id} type="button" draggable={b.tt !== 'da-dang'} onDragStart={(e) => e.dataTransfer.setData('text/plain', b.id)} onClick={() => onMo(b.id)}
                      className={`w-full text-left rounded border border-gray-200 dark:border-gray-700 border-l-4 ${VIEN[b.tt]} bg-white dark:bg-gray-800 px-1.5 py-1 hover:shadow-sm`}>
                      <div className="flex items-center gap-1 text-[11px] text-gray-500">
                        <span className="tabular-nums">{new Date(b.luc).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</span>
                        <span className="flex gap-0.5 ml-auto">{(b.kenh || []).map((ma) => { const kk = kenh.find((x) => x.ma === ma); return kk ? <i key={ma} title={kk.ten} className={LOAI[kk.loai]?.icon} /> : null; })}</span>
                      </div>
                      {che !== 'thang' && b.anh && <img src={b.anh} alt="" className="w-full h-16 object-cover rounded mt-1" />}
                      <p className="text-xs line-clamp-2 dark:text-gray-200">{(b.noiDung || b.yTuong || 'Bài chưa có nội dung').split('\n')[0]}</p>
                    </button>
                  ))}
                  {ds.length > toiDa && <button type="button" className="text-xs text-blue-600" onClick={() => { const s2 = new Set(mo); if (s2.has(k)) s2.delete(k); else s2.add(k); setMo(s2); }}>
                    {mo.has(k) ? 'Thu gọn' : `+ Xem thêm (${ds.length - toiDa})`}</button>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <p className="px-2 py-1.5 text-[11px] text-gray-500 flex flex-wrap gap-3">
        {(Object.keys(TT) as Bai['tt'][]).map((t) => <span key={t} className="flex items-center gap-1"><span className={`w-2 h-2 rounded-sm ${VIEN[t].replace('border-l-', 'bg-')}`} />{TT[t][0]}</span>)}
        <span>· Kéo thẻ sang ngày khác để dời lịch</span>
      </p>
    </div>
  );
}
