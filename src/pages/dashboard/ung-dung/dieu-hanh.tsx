import { useEffect, useState } from 'react';
import KhungUngDung from './KhungUngDung';
import ChuMarkdown from '../components/ChuMarkdown';
import * as erp from '../../../lib/erp-db';
import * as crm from '../../../lib/crm-db';
import * as ns from '../../../lib/nhan-su-db';
import * as vh from '../../../lib/van-hanh-db';
import { o, the, nut, nutVien, ChiSo } from './erp-ui';
import { useAI, ChonModelAI } from './ai-van-hanh';

/**
 * Trợ lý điều hành ("bot trưởng"): đọc toàn bộ CRM, bán hàng, kho, thu chi, nhân sự, công việc, đơn duyệt,
 * hộp chat và tài liệu nội bộ, rồi báo cáo/điều phối. Đề xuất việc → người dùng bấm duyệt mới ghi vào Công việc.
 */
type ViecDeXuat = { ten: string; nguoi?: string; han?: string; uuTien?: string };

async function chupCongTy(): Promise<{ chu: string; so: Record<string, number> }> {
  const hn = erp.homNay();
  const [tq, lh, ch, nv, cv, dd, ht, tl, lich, don] = await Promise.all([
    erp.tongQuan(), crm.docHet<crm.LienHe>('lienHe'), crm.docHet<crm.CoHoi>('coHoi'), ns.docHet<ns.NhanVien>('nhanVien'),
    vh.docHet<vh.CongViec>('congViec'), vh.docHet<vh.DonDuyet>('donDuyet'), vh.docHet<vh.HoiThoai>('hoiThoai'),
    vh.docHet<vh.TaiLieu>('taiLieu'), vh.docHet<vh.LichHop>('lichHop'), erp.docHet<erp.DonHang>('donHang')]);
  const tenNv = (id: string) => nv.find((x) => x.id === id)?.ten || 'chưa giao';
  const mo = cv.filter((x) => x.tt !== 'xong');
  const dong = [
    `# Ảnh chụp công ty ngày ${hn}`,
    `## Bán hàng & tài chính\nHôm nay: doanh thu ${erp.vnd(tq.dtHomNay)}, ${tq.donHomNay} đơn. Tháng: doanh thu ${erp.vnd(tq.dtThang)}, lãi gộp ${erp.vnd(tq.laiThang)}, ${tq.donThang} đơn, huỷ ${tq.huyThang}. Thu tháng ${erp.vnd(tq.thuThang)}, chi tháng ${erp.vnd(tq.chiThang)}. Công nợ khách ${erp.vnd(tq.congNo)}.`,
    `Top sản phẩm: ${tq.topSp.slice(0, 5).map((s) => `${s.ten} (${s.sl})`).join(', ') || 'chưa có'}. Sắp hết hàng: ${tq.sapHetDs.map((s) => `${s.ten} còn ${s.ton}`).join(', ') || 'không'}. Giá trị tồn ${erp.vnd(tq.giaTriTon)}.`,
    `Đơn gần nhất: ${don.sort((a, b) => b.tao - a.tao).slice(0, 5).map((d) => `${d.so} ${d.tenKhach} ${erp.vnd(erp.tongDon(d))}${d.trangThai === 'huy' ? ' (huỷ)' : ''}`).join('; ') || 'chưa có'}.`,
    `## CRM\n${lh.length} khách. Cơ hội đang mở: ${ch.filter((c) => c.giaiDoan !== 'thang' && c.giaiDoan !== 'thua').map((c) => `${c.ten} ${erp.vnd(c.giaTri)} [${c.giaiDoan}]${c.ngayChot ? ' chốt ' + c.ngayChot : ''}`).join('; ') || 'không'}.`,
    `## Nhân sự\n${nv.filter((x) => !x.nghi).map((x) => `${x.ten} (${x.chucVu || 'NV'}${x.phongBan ? ', ' + x.phongBan : ''})`).join(', ') || 'chưa có nhân viên'}.`,
    `## Công việc đang mở (${mo.length})\n` + mo.slice(0, 40).map((x) => `- ${x.ten} · ${tenNv(x.nguoiId)} · ${x.tt} · hạn ${x.han || 'không'}${x.han && x.han < hn ? ' QUÁ HẠN' : ''}`).join('\n'),
    `## Đơn chờ duyệt\n` + (dd.filter((d) => d.tt === 'cho').map((d) => `- ${vh.TEN_DON[d.loai].ten} · ${tenNv(d.nguoiId)} · ${d.soTien ? erp.vnd(d.soTien) : d.tu}`).join('\n') || 'không'),
    `## Hộp chat khách\nMới chưa trả lời: ${ht.filter((h) => h.tt === 'moi').map((h) => `${h.ten} (${vh.TEN_KENH[h.kenh].ten}): "${h.tin.at(-1)?.chu.slice(0, 80) || ''}"`).join('; ') || 'không'}.`,
    `## Lịch họp sắp tới\n${lich.filter((l) => l.ngay >= hn).map((l) => `${l.ngay} ${l.gio} ${l.ten}`).join('; ') || 'không'}.`,
    `## Tài liệu nội bộ (quy định công ty)\n` + tl.map((t) => `### ${t.thuMuc} / ${t.ten}\n${t.noiDung.slice(0, 1500)}`).join('\n').slice(0, 12000),
  ];
  return { chu: dong.join('\n\n'), so: { dtThang: tq.dtThang, viecMo: mo.length, quaHan: mo.filter((x) => x.han && x.han < hn).length, choDuyet: dd.filter((d) => d.tt === 'cho').length, chatMoi: ht.filter((h) => h.tt === 'moi').length, nv: nv.length } };
}

const HE_THONG = 'Bạn là trợ lý điều hành (COO) của một doanh nghiệp nhỏ ở Việt Nam. Bạn được đọc ảnh chụp toàn bộ dữ liệu công ty bên dưới: bán hàng, kho, thu chi, CRM, nhân sự, công việc, đơn duyệt, hộp chat và tài liệu nội bộ. Chỉ dựa vào số liệu đó, không bịa; thiếu thì nói thiếu. Tuân theo tài liệu nội bộ. Trả lời markdown ngắn gọn, ưu tiên việc cần làm ngay. Nếu đề xuất giao việc, cuối câu trả lời thêm khối ```json là mảng [{"ten":"...","nguoi":"tên nhân viên hoặc rỗng","han":"YYYY-MM-DD","uuTien":"thap|vua|cao"}].';
const GOI_Y = ['Báo cáo sáng nay: việc gì cần làm ngay?', 'Phân công lại việc quá hạn cho hợp lý', 'Kế hoạch marketing tuần này dựa trên sản phẩm bán chạy', 'Viết 3 bài đăng Facebook cho sản phẩm bán chạy', 'Khách nào cần chăm sóc / đòi nợ?', 'Đánh giá dòng tiền tháng này'];

export default function DieuHanhTrang() {
  const [so, setSo] = useState<Record<string, number>>({});
  const [cau, setCau] = useState('');
  const [lichSu, setLichSu] = useState<{ hoi: string; dap: string }[]>([]);
  const [deXuat, setDeXuat] = useState<ViecDeXuat[]>([]);
  const [bao, setBao] = useState('');
  const ai = useAI();
  useEffect(() => { chupCongTy().then((c) => setSo(c.so)).catch((e) => setBao(String(e))); }, []);

  async function hoi(c: string) {
    if (!c.trim()) return;
    const { chu, so: s } = await chupCongTy(); setSo(s);
    const truoc = lichSu.slice(-3).map((x) => `Sếp hỏi: ${x.hoi}\nTrợ lý: ${x.dap.slice(0, 1500)}`).join('\n\n');
    const r = await ai.hoi(HE_THONG, `${chu}\n\n${truoc ? '# Trao đổi trước\n' + truoc + '\n\n' : ''}# Yêu cầu\n${c}`);
    if (!r) return;
    setLichSu((l) => [...l, { hoi: c, dap: r }]); setCau('');
    setDeXuat(vh.docMang<ViecDeXuat>(r).filter((v) => v && v.ten));
  }
  async function giaoViec() {
    const nv = await ns.docHet<ns.NhanVien>('nhanVien');
    let t = Date.now();
    for (const v of deXuat) {
      const n = nv.find((k) => v.nguoi && k.ten.toLowerCase().includes(String(v.nguoi).toLowerCase()));
      await vh.ghi('congViec', { id: erp.taoId(), duAnId: '', ten: String(v.ten), moTa: 'Trợ lý điều hành giao', nguoiId: n?.id || '', han: /^\d{4}-\d{2}-\d{2}$/.test(String(v.han)) ? String(v.han) : '', uuTien: (['thap', 'vua', 'cao'].includes(String(v.uuTien)) ? v.uuTien : 'vua') as vh.CongViec['uuTien'], tt: 'can-lam', tao: t++ } satisfies vh.CongViec);
    }
    setBao(`Đã giao ${deXuat.length} việc vào module Công việc.`); setDeXuat([]); setSo((await chupCongTy()).so);
  }

  return (
    <KhungUngDung duong="/dashboard/ung-dung/dieu-hanh" tieuDe="Trợ lý điều hành" icon="ri-user-star-line"
      mo="Bot trưởng đọc toàn bộ CRM, bán hàng, kho, thu chi, nhân sự, công việc, chat và tài liệu nội bộ để báo cáo, điều phối, lên kế hoạch marketing.">
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-5 mb-5">
        <ChiSo icon="ri-money-dollar-circle-line" mau="xanh" nhan="Doanh thu tháng" so={erp.vnd(so.dtThang || 0)} />
        <ChiSo icon="ri-task-line" mau="lam" nhan="Việc đang mở" so={String(so.viecMo ?? 0)} />
        <ChiSo icon="ri-alarm-warning-line" mau="do" nhan="Quá hạn" so={String(so.quaHan ?? 0)} />
        <ChiSo icon="ri-file-check-line" mau="vang" nhan="Đơn chờ duyệt" so={String(so.choDuyet ?? 0)} />
        <ChiSo icon="ri-chat-smile-3-line" mau="tim" nhan="Chat chưa trả lời" so={String(so.chatMoi ?? 0)} />
      </div>
      <div className={the + ' p-4 grid gap-3'}>
        <ChonModelAI ai={ai} />
        <div className="flex flex-wrap gap-2">{GOI_Y.map((g) => <button key={g} className={nutVien} disabled={ai.dang} onClick={() => void hoi(g)}>{g}</button>)}</div>
        {lichSu.map((x, i) => (
          <div key={i} className="grid gap-1.5">
            <div className="ml-auto max-w-[80%] rounded-2xl bg-[#2f9e44] text-white px-3 py-1.5 text-sm">{x.hoi}</div>
            <div className="rounded-xl bg-gray-50 dark:bg-gray-800 p-3 text-sm"><ChuMarkdown chu={x.dap} /></div>
          </div>
        ))}
        {ai.dang && <div className="rounded-xl bg-gray-50 dark:bg-gray-800 p-3 text-sm"><ChuMarkdown chu={ai.ra || 'Đang đọc dữ liệu công ty…'} /></div>}
        {ai.loi && <p className="text-sm text-rose-600">{ai.loi}</p>}
        {!!deXuat.length && !ai.dang && (
          <div className="rounded-xl border border-[#2f9e44]/40 p-3 grid gap-2 text-sm">
            <b>Trợ lý đề xuất giao {deXuat.length} việc</b>
            <ul className="list-disc pl-5">{deXuat.map((v, i) => <li key={i}>{v.ten}{v.nguoi ? ` — ${v.nguoi}` : ''}{v.han ? ` · hạn ${v.han}` : ''}</li>)}</ul>
            <div className="flex gap-2"><button className={nut} onClick={() => void giaoViec()}>Duyệt và giao việc</button><button className={nutVien} onClick={() => setDeXuat([])}>Bỏ qua</button></div>
          </div>
        )}
        {bao && <p className="text-sm text-emerald-700" role="status">{bao}</p>}
        <textarea className={o} rows={3} placeholder="Giao việc cho trợ lý: vd Lên kế hoạch khuyến mãi 11/11, chia việc cho mọi người" value={cau} onChange={(e) => setCau(e.target.value)} />
        <div><button className={nut} disabled={ai.dang || !ai.model} onClick={() => void hoi(cau)}>{ai.dang ? 'Đang làm…' : 'Gửi trợ lý'}</button></div>
        <p className="text-xs text-gray-500">Mỗi câu hỏi gửi ảnh chụp dữ liệu công ty (lưu trong trình duyệt này) lên AI qua API RevidAPI bằng key của bạn. Trợ lý chỉ đề xuất; việc chỉ được ghi khi bạn bấm duyệt.</p>
      </div>
    </KhungUngDung>
  );
}
