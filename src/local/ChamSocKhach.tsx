import { useEffect, useMemo, useState } from 'react';
import KhungLocal from './KhungLocal';
import { docHet, homNay, tongDon, vnd, taoId, type DonHang } from '../lib/erp-db';
import { hoiAI } from '../lib/ung-dung';
import { useModels, ChonModel, lop, the } from '../pages/dashboard/ung-dung/CongCuAI';
import { mayChu } from '../lib/dong-bo';
import { docThuMuc, luuBanGhi, xoaBanGhi, type BanGhi } from './ban-ghi';

/**
 * Chăm sóc & remarketing: chia khách từ đơn hàng + hộp thư, AI soạn tin riêng từng người, chủ duyệt rồi
 * tự bấm gửi qua đúng cuộc chat. Không có nút gửi hàng loạt: Fanpage chỉ cho nhắn trong 24 giờ sau tin cuối
 * của khách, Zalo cá nhân nhắn dồn dễ bị khoá.
 */
const THU_MUC = 'Chăm sóc khách';
type Khach = { ma: string; ten: string; sdt: string; soDon: number; tong: number; cuoi: string; dauNam?: string; mon: string; tinCuoi?: string };
type Cuoc = { khoa: string; kenh: string; ma: string; ten: string; tin_cuoi: string; luc: number };
type Nhap = { khach: string; sdt: string; nhom: string; tin: string; tt: 'nhap' | 'duyet' | 'da-gui'; tao: number; gui?: number };
type Nhom = 'lau' | 'ky-niem' | 'than-thiet' | 'hoi-chua-mua';
const NHOM: { id: Nhom; ten: string; mo: string; yeuCau: string }[] = [
  { id: 'lau', ten: 'Lâu không mua', mo: 'Đơn cuối quá 60 ngày', yeuCau: 'Khách đã lâu không quay lại. Hỏi thăm, nhắc món họ từng thích, mời ghé lại. Không bịa ưu đãi.' },
  { id: 'ky-niem', ten: 'Sắp tròn năm', mo: 'Năm ngoái đặt vào 2 tuần tới (sinh nhật, kỷ niệm)', yeuCau: 'Năm ngoái khách đặt bánh vào dịp này (có thể là sinh nhật/kỷ niệm). Nhắc nhẹ, hỏi năm nay có cần đặt trước không.' },
  { id: 'than-thiet', ten: 'Khách thân thiết', mo: '10 người mua nhiều nhất', yeuCau: 'Khách quen mua nhiều. Cảm ơn chân thành, báo mẫu mới nếu có, mời góp ý.' },
  { id: 'hoi-chua-mua', ten: 'Hỏi mà chưa mua', mo: 'Có chat nhưng chưa có đơn', yeuCau: 'Khách đã nhắn hỏi nhưng chưa đặt. Nhắc lại câu họ hỏi, trả lời gọn, mời đặt. Không ép.' },
];
const ngayTru = (n: number) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const nut = 'px-3 py-1.5 rounded-lg text-sm font-medium';

export default function ChamSocKhach() {
  const m = useModels();
  const [don, setDon] = useState<DonHang[]>([]);
  const [cuoc, setCuoc] = useState<Cuoc[]>([]);
  const [nhap, setNhap] = useState<BanGhi<Nhap>[]>([]);
  const [nhom, setNhom] = useState<Nhom>('lau');
  const [chon, setChon] = useState<Set<string>>(new Set());
  const [dang, setDang] = useState(''), [loi, setLoi] = useState('');
  const napNhap = () => docThuMuc<Nhap>(THU_MUC).then((d) => setNhap(d.sort((a, b) => b.tao - a.tao)));
  useEffect(() => {
    void docHet<DonHang>('donHang').then(setDon);
    void napNhap();
    mayChu<Cuoc[]>('/api/hop-thu').then((d) => setCuoc(Array.isArray(d) ? d : [])).catch(() => setCuoc([]));
  }, []);

  const khach = useMemo(() => {
    const ds = new Map<string, Khach>();
    for (const d of don) {
      if (d.trangThai === 'huy' || !(d.tenKhach || d.sdt)) continue;
      const ma = (d.sdt || d.tenKhach).trim().toLowerCase();
      const k = ds.get(ma) || { ma, ten: d.tenKhach || d.sdt, sdt: d.sdt || '', soDon: 0, tong: 0, cuoi: '', mon: '' };
      k.soDon++; k.tong += tongDon(d);
      if (d.ngay > k.cuoi) { k.cuoi = d.ngay; k.mon = d.dong.map((x) => x.ten).join(', '); }
      const namNgoai = ngayTru(365), toi = ngayTru(351);
      if (d.ngay >= namNgoai && d.ngay <= toi) k.dauNam = d.ngay;
      ds.set(ma, k);
    }
    return [...ds.values()];
  }, [don]);

  const ten = (s: string) => s.trim().toLowerCase();
  const timCuoc = (k: { ten: string; sdt: string }) => cuoc.find((c) => (k.sdt && c.ma.includes(k.sdt)) || ten(c.ten || '') === ten(k.ten));
  const ds: Khach[] = useMemo(() => {
    if (nhom === 'lau') return khach.filter((k) => k.cuoi < ngayTru(60)).sort((a, b) => b.tong - a.tong);
    if (nhom === 'ky-niem') return khach.filter((k) => k.dauNam);
    if (nhom === 'than-thiet') return [...khach].sort((a, b) => b.tong - a.tong).slice(0, 10);
    const daMua = new Set(khach.map((k) => ten(k.ten)));
    return cuoc.filter((c) => c.ten && !daMua.has(ten(c.ten))).slice(0, 30)
      .map((c) => ({ ma: c.khoa, ten: c.ten, sdt: '', soDon: 0, tong: 0, cuoi: new Date(c.luc).toISOString().slice(0, 10), mon: '', tinCuoi: c.tin_cuoi }));
  }, [nhom, khach, cuoc]);

  async function soan() {
    const lay = ds.filter((k) => chon.has(k.ma)).slice(0, 10);
    if (!lay.length) return setLoi('Chọn ít nhất một khách (tối đa 10 mỗi lượt).');
    setLoi(''); setDang('Đang soạn…');
    const n = NHOM.find((x) => x.id === nhom)!;
    try {
      const ra = await hoiAI(m.model, [
        { role: 'system', content: `Bạn là nhân viên chăm sóc khách của tiệm bánh nhỏ. Viết tin nhắn riêng cho từng khách, xưng "em", gọi khách bằng tên, 2-4 câu, tự nhiên như người thật nhắn Zalo/Messenger. ${n.yeuCau} Không dùng từ tuyệt đối, không hứa giảm giá nếu không được nêu. Trả đúng dạng: mỗi khách một khối "### <số thứ tự>" rồi xuống dòng là tin nhắn, không thêm gì khác.` },
        { role: 'user', content: lay.map((k, i) => `${i + 1}. ${k.ten} | ${k.soDon} đơn | ${vnd(k.tong)} | lần cuối ${k.cuoi}${k.mon ? ` | món: ${k.mon}` : ''}${k.tinCuoi ? ` | khách hỏi: "${k.tinCuoi.slice(0, 120)}"` : ''}`).join('\n') },
      ]);
      const khoi = ra.split(/^###\s*/m).slice(1);
      for (const kh of khoi) {
        const so = Number(kh.match(/^\d+/)?.[0]); const tin = kh.replace(/^\d+[^\n]*\n?/, '').trim();
        const k = lay[so - 1]; if (!k || !tin) continue;
        await luuBanGhi<Nhap>(THU_MUC, { id: taoId(), ten: k.ten, khach: k.ten, sdt: k.sdt, nhom: n.ten, tin, tt: 'nhap', tao: Date.now() });
      }
      if (!khoi.length) setLoi('AI trả sai dạng, bấm soạn lại.');
      setChon(new Set()); await napNhap();
    } catch (e) { setLoi((e as Error).message); }
    setDang('');
  }

  async function gui(b: BanGhi<Nhap>) {
    const c = timCuoc({ ten: b.khach, sdt: b.sdt });
    if (!c) return;
    setDang('Đang gửi…');
    try {
      await mayChu('/api/hop-thu/gui', { khoa: c.khoa, chu: b.tin });
      await luuBanGhi<Nhap>(THU_MUC, { ...b, tt: 'da-gui', gui: Date.now() }); await napNhap();
    } catch (e) { setLoi((e as Error).message); }
    setDang('');
  }

  return (
    <KhungLocal duong="/cham-soc-khach" tieuDe="Chăm sóc & remarketing" icon="ri-heart-pulse-line"
      mo="Chia khách theo lịch sử mua, AI soạn tin riêng từng người. Chủ duyệt từng tin rồi tự bấm gửi — không gửi hàng loạt.">
      <div className="flex flex-wrap gap-2 mb-4">
        {NHOM.map((n) => (
          <button key={n.id} type="button" onClick={() => { setNhom(n.id); setChon(new Set()); }}
            className={`${nut} border ${nhom === n.id ? 'bg-rose-600 text-white border-rose-600' : 'border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200'}`}>
            {n.ten} <span className="opacity-70">· {n.id === nhom ? ds.length : ''}</span>
          </button>
        ))}
      </div>
      <div className="grid lg:grid-cols-2 gap-4">
        <section className={`${the} p-4`}>
          <p className="text-xs text-gray-500 mb-2">{NHOM.find((x) => x.id === nhom)!.mo} · tính đến {homNay()}</p>
          <div className="max-h-[420px] overflow-y-auto divide-y divide-gray-100 dark:divide-gray-800">
            {!ds.length && <p className="text-sm text-gray-400 py-6 text-center">Không có khách nào trong nhóm này.</p>}
            {ds.map((k) => (
              <label key={k.ma} className="flex items-start gap-2 py-2 text-sm cursor-pointer">
                <input type="checkbox" className="mt-1" checked={chon.has(k.ma)} onChange={(e) => { const s = new Set(chon); if (e.target.checked) s.add(k.ma); else s.delete(k.ma); setChon(s); }} />
                <span className="min-w-0 flex-1">
                  <span className="font-medium text-gray-800 dark:text-gray-100">{k.ten}</span>
                  {timCuoc(k) && <i className="ri-chat-3-line ml-1 text-emerald-600" title="Có cuộc chat — gửi được từ đây" />}
                  <span className="block text-xs text-gray-500 truncate">
                    {k.soDon ? `${k.soDon} đơn · ${vnd(k.tong)} · lần cuối ${k.cuoi}${k.mon ? ' · ' + k.mon : ''}` : `Hỏi: ${k.tinCuoi || ''}`}
                  </span>
                </span>
              </label>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 mt-3">
            <ChonModel {...m} />
            <button type="button" disabled={!!dang} onClick={soan} className={`${nut} bg-rose-600 text-white disabled:opacity-50`}>
              {dang || `AI soạn tin (${chon.size})`}
            </button>
            {loi && <span className="text-sm text-red-600">{loi}</span>}
          </div>
        </section>

        <section className={`${the} p-4`}>
          <h3 className="font-semibold text-gray-900 dark:text-white mb-1">Tin chờ duyệt · {nhap.filter((b) => b.tt !== 'da-gui').length}</h3>
          <p className="text-xs text-gray-500 mb-3">Fanpage chỉ nhắn được khi khách nhắn trong 24 giờ qua; ngoài hạn đó bấm Chép rồi nhắn tay hoặc gọi điện.</p>
          <div className="space-y-3 max-h-[520px] overflow-y-auto">
            {!nhap.length && <p className="text-sm text-gray-400">Chưa có bản nháp.</p>}
            {nhap.map((b) => {
              const c = timCuoc({ ten: b.khach, sdt: b.sdt });
              return (
                <div key={b.id} className="rounded-xl border border-gray-100 dark:border-gray-800 p-3">
                  <div className="flex items-center gap-2 text-sm mb-1">
                    <b className="text-gray-800 dark:text-gray-100">{b.khach}</b>
                    <span className="text-xs text-gray-400">{b.nhom}</span>
                    <span className={`ml-auto text-xs px-2 py-0.5 rounded-full ${b.tt === 'da-gui' ? 'bg-emerald-100 text-emerald-700' : b.tt === 'duyet' ? 'bg-blue-100 text-blue-700' : 'bg-amber-100 text-amber-700'}`}>
                      {b.tt === 'da-gui' ? 'Đã gửi' : b.tt === 'duyet' ? 'Đã duyệt' : 'Nháp'}
                    </span>
                  </div>
                  <textarea className={`${lop} min-h-[72px]`} value={b.tin} disabled={b.tt === 'da-gui'}
                    onChange={(e) => setNhap(nhap.map((x) => x.id === b.id ? { ...x, tin: e.target.value } : x))}
                    onBlur={() => void luuBanGhi<Nhap>(THU_MUC, b)} />
                  {b.tt !== 'da-gui' && (
                    <div className="flex flex-wrap gap-2 mt-2">
                      {b.tt === 'nhap'
                        ? <button type="button" className={`${nut} bg-blue-600 text-white`} onClick={() => void luuBanGhi<Nhap>(THU_MUC, { ...b, tt: 'duyet' }).then(napNhap)}>Duyệt</button>
                        : c ? <button type="button" disabled={!!dang} className={`${nut} bg-emerald-600 text-white`} onClick={() => void gui(b)}>Gửi qua {c.kenh}</button>
                          : <span className="text-xs text-gray-500 self-center">Chưa có cuộc chat với khách này{b.sdt ? ` · SĐT ${b.sdt}` : ''}</span>}
                      <button type="button" className={`${nut} border border-gray-200 dark:border-gray-700`} onClick={() => void navigator.clipboard.writeText(b.tin)}>Chép</button>
                      {b.tt === 'duyet' && !c && <button type="button" className={`${nut} border border-gray-200 dark:border-gray-700`} onClick={() => void luuBanGhi<Nhap>(THU_MUC, { ...b, tt: 'da-gui', gui: Date.now() }).then(napNhap)}>Đã nhắn tay</button>}
                      <button type="button" className={`${nut} text-red-600 ml-auto`} onClick={() => void xoaBanGhi(b.id).then(napNhap)}>Xoá</button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </KhungLocal>
  );
}
