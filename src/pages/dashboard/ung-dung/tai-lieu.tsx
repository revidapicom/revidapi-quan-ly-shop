import { useCallback, useEffect, useState } from 'react';
import KhungUngDung from './KhungUngDung';
import ChuMarkdown from '../components/ChuMarkdown';
import { taoId } from '../../../lib/erp-db';
import { docHet, ghi, xoa, type TaiLieu } from '../../../lib/van-hanh-db';
import { o, the, nut, nutVien, nutNho, Trong, boDau } from './erp-ui';
import { useAI, ChonModelAI } from './ai-van-hanh';
import { docKetNoi } from '../../../lib/dong-bo';
import { docTepTaiLieu, NHAN_TEP, TEP_TOI_DA } from '../../../lib/tai-lieu';

/** Wiki nội bộ: quy trình, chính sách, mẫu trả lời. Markdown, chia thư mục; AI soạn SOP. Trợ lý Điều hành đọc được kho này. */
/** AI từng đặt thư mục lung tung ("BaoCaoThiTruong", "Kho/Kiểm kê", "Khach-tiem-nang") và lưu trùng: hiển thị gọn theo 8 thư mục cố định,
 * tên có gạch nối thành chữ, trùng tên trong cùng thư mục chỉ hiện bản mới nhất. Không sửa dữ liệu; mở ra lưu lại mới ghi bản gọn. */
const THU_MUC = ['Báo cáo', 'Kho', 'Bán hàng', 'Kế toán', 'Khách hàng', 'Nhân sự', 'Thị trường', 'Quy trình'];
const kh = (x: string) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '');
const TU_KHOA: [string, RegExp][] = [['Kho', /kho|kiemke|nguyenlieu|tonkho/], ['Kế toán', /ketoan|congno|doichieu|thuchi|chiphi/], ['Khách hàng', /khach|crm/],
  ['Bán hàng', /banhang|donhang|giaban|sanpham/], ['Nhân sự', /nhansu|chamcong|luong/], ['Thị trường', /thitruong|doithu|mangxahoi|binhluan/], ['Quy trình', /quytrinh|sop|chinhsach/]];
const thuMucGon = (t: string) => /^(Drive|Tệp)\//.test(t) ? t : THU_MUC.find((x) => kh(t) === kh(x)) || TU_KHOA.find(([, r]) => r.test(kh(t)))?.[0] || (t.trim() ? 'Báo cáo' : 'Chung');
function gon(ds: TaiLieu[]) {
  const moi = new Map<string, TaiLieu>();
  for (const x of ds) {
    if (x.thuMuc === 'Lịch đăng bài') continue;   // bài đăng có trang riêng
    const ten = !/\s/.test(x.ten) && x.ten.includes('-') ? x.ten.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()) : x.ten;
    const v = { ...x, ten, thuMuc: thuMucGon(x.thuMuc || ''), noiDung: x.noiDung.replace(/\\n/g, '\n') }, k = v.thuMuc + '|' + kh(ten);
    if (!moi.has(k) || (moi.get(k)!.sua || 0) < (v.sua || 0)) moi.set(k, v);
  }
  return [...moi.values()];
}

export default function TaiLieuTrang() {
  const [ds, setDs] = useState<TaiLieu[]>([]);
  const [chon, setChon] = useState<TaiLieu | null>(null);
  const [soan, setSoan] = useState(false);
  const [tim, setTim] = useState('');
  const [yeuCau, setYeuCau] = useState('');
  const ai = useAI();

  const tai = useCallback(async () => setDs(gon(await docHet<TaiLieu>('taiLieu')).sort((a, b) => a.thuMuc.localeCompare(b.thuMuc) || a.ten.localeCompare(b.ten))), []);
  useEffect(() => { void tai(); }, [tai]);

  const loc = ds.filter((x) => !tim.trim() || boDau(x.ten + ' ' + x.thuMuc + ' ' + x.noiDung).includes(boDau(tim)));
  const thuMuc = [...new Set(loc.map((x) => x.thuMuc || 'Chung'))];
  const [nap, setNap] = useState('');
  // Tải nhiều tệp hoặc cả thư mục: thư mục (kể cả thư mục con) thành nhóm "Tệp/…", tệp trùng tên trong nhóm thì ghi đè.
  const taiLen = async (ds0: FileList | null) => {
    const ds = [...(ds0 || [])].filter((f) => f.size <= TEP_TOI_DA && NHAN_TEP.split(',').some((d) => f.name.toLowerCase().endsWith(d)));
    if (!ds.length) return setNap('Không có tệp đọc được (PDF, Word, Excel, PowerPoint, txt, md, csv).');
    const cu = await docHet<TaiLieu>('taiLieu'); let ok = 0, loi = 0;
    for (const f of ds) {
      setNap(`Đang đọc ${ok + loi + 1}/${ds.length}: ${f.name}`);
      const duong = (f.webkitRelativePath || '').split('/').slice(0, -1);
      const thuMuc = 'Tệp/' + (duong.join('/') || 'Tải lên'), ten = f.name.replace(/\.[^.]+$/, '');
      try {
        const t = await docTepTaiLieu(f);
        const id = cu.find((x) => x.thuMuc === thuMuc && x.ten === ten)?.id || taoId();
        await ghi('taiLieu', { id, thuMuc, ten, noiDung: t.trang.join('\n\n'), sua: Date.now() }); ok++;
      } catch { loi++; }
    }
    setNap(`Đã thêm ${ok} tệp` + (loi ? `, ${loi} tệp không đọc được` : '')); await tai();
  };
  const moi = () => { setChon({ id: taoId(), thuMuc: 'Quy trình', ten: '', noiDung: '', sua: 0 }); setSoan(true); };
  async function luu() {
    if (!chon?.ten.trim()) return;
    const x = { ...chon, thuMuc: chon.thuMuc.trim() || 'Chung', sua: Date.now() }; await ghi('taiLieu', x); setChon(x); setSoan(false); await tai();
  }
  async function aiSoan() {
    if (!chon || !yeuCau.trim()) return;
    const r = await ai.hoi('Bạn soạn tài liệu nội bộ (SOP, chính sách, hướng dẫn) cho doanh nghiệp nhỏ ở Việt Nam. Viết markdown rõ ràng: mục đích, phạm vi, các bước đánh số, người chịu trách nhiệm, lưu ý. Không bịa số liệu cụ thể — để [điền] nếu cần.',
      `Yêu cầu: ${yeuCau}${chon.noiDung ? '\n\nBản hiện có (sửa/bổ sung):\n' + chon.noiDung : ''}`);
    if (r) setChon({ ...chon, ten: chon.ten || yeuCau.slice(0, 60), noiDung: r.trim() });
  }

  return (
    <KhungUngDung duong="/dashboard/ung-dung/tai-lieu" tieuDe="Tài liệu nội bộ" icon="ri-book-2-line"
      mo="Quy trình, chính sách, mẫu trả lời khách — một chỗ cho cả công ty. AI soạn SOP; trợ lý Điều hành đọc được.">
      <div className="grid gap-3 lg:grid-cols-[17rem_1fr]">
        <div className={the + ' p-2.5 grid gap-2 content-start'}>
          <div className="flex gap-1"><input className={o} placeholder="Tìm tài liệu…" value={tim} onChange={(e) => setTim(e.target.value)} /><button className={nutNho} aria-label="Tài liệu mới" onClick={moi}><i className="ri-add-line" /></button>
            <label className={nutNho + ' cursor-pointer'} title="Tải tệp lên" aria-label="Tải tệp lên"><i className="ri-file-upload-line" /><input type="file" multiple hidden accept={NHAN_TEP} onChange={(e) => { void taiLen(e.target.files); e.target.value = ''; }} /></label>
            <label className={nutNho + ' cursor-pointer'} title="Tải cả thư mục" aria-label="Tải cả thư mục"><i className="ri-folder-upload-line" /><input type="file" hidden {...{ webkitdirectory: '' }} onChange={(e) => { void taiLen(e.target.files); e.target.value = ''; }} /></label>
            {docKetNoi() && <a href="#/ket-noi" className={nutNho} title="Nối Google Drive / Google Sheet" aria-label="Nối Google Drive / Google Sheet"><i className="ri-google-fill" /></a>}</div>
          {nap && <p className="text-xs text-gray-500 px-1">{nap}</p>}
          {thuMuc.map((m) => (
            <div key={m}>
              <div className="text-xs font-semibold text-gray-500 px-1 mt-1"><i className="ri-folder-line" /> {m}</div>
              {loc.filter((x) => (x.thuMuc || 'Chung') === m).map((x) => (
                <button key={x.id} onClick={() => { setChon(x); setSoan(false); }} className={'block w-full text-left rounded-lg px-2 py-1.5 text-sm ' + (chon?.id === x.id ? 'bg-[#2f9e44]/10' : 'hover:bg-gray-50 dark:hover:bg-gray-800')}>{x.ten}</button>
              ))}
            </div>
          ))}
          {!loc.length && <p className="text-xs text-gray-500 p-1">Chưa có tài liệu.</p>}
        </div>
        {chon ? (
          <div className={the + ' p-4 grid gap-3 content-start'}>
            {soan ? (<>
              <div className="flex gap-2 flex-wrap">
                <input className={o + ' max-w-[10rem]'} placeholder="Thư mục" value={chon.thuMuc} onChange={(e) => setChon({ ...chon, thuMuc: e.target.value })} />
                <input className={o + ' flex-1'} placeholder="Tên tài liệu" value={chon.ten} onChange={(e) => setChon({ ...chon, ten: e.target.value })} />
              </div>
              <textarea className={o + ' font-mono text-xs'} rows={16} value={chon.noiDung} onChange={(e) => setChon({ ...chon, noiDung: e.target.value })} placeholder="Nội dung markdown" />
              <div className="flex gap-2 flex-wrap items-center">
                <input className={o + ' flex-1 min-w-[14rem]'} placeholder="AI soạn: vd Quy trình đổi trả hàng trong 7 ngày" value={yeuCau} onChange={(e) => setYeuCau(e.target.value)} />
                <button className={nutVien} disabled={ai.dang || !ai.model} onClick={() => void aiSoan()}><i className="ri-sparkling-2-line" /> {ai.dang ? 'Đang soạn…' : 'AI soạn'}</button>
                <ChonModelAI ai={ai} />
              </div>
              {ai.loi && <p className="text-sm text-rose-600">{ai.loi}</p>}
              {ai.dang && ai.ra && <div className="text-xs text-gray-500 whitespace-pre-wrap max-h-40 overflow-auto">{ai.ra}</div>}
              <div className="flex justify-between"><button className={nutVien} onClick={() => { setSoan(false); if (!chon.sua) setChon(null); }}>Huỷ</button><button className={nut} onClick={() => void luu()}>Lưu</button></div>
            </>) : (<>
              <div className="flex items-center gap-2"><h2 className="text-lg font-semibold flex-1">{chon.ten}</h2>
                <button className={nutNho} onClick={() => setSoan(true)}>Sửa</button>
                <button className={nutNho} onClick={async () => { await xoa('taiLieu', chon.id); setChon(null); await tai(); }}>Xoá</button></div>
              <div className="text-xs text-gray-500">{chon.thuMuc} · sửa {new Date(chon.sua).toLocaleString('vi-VN')}</div>
              <div className="text-sm"><ChuMarkdown chu={chon.noiDung} /></div>
            </>)}
          </div>
        ) : <div className={the}><Trong icon="ri-book-2-line" tieuDe="Chọn hoặc tạo tài liệu" mo="Ghi lại quy trình để người mới làm đúng ngay, và để trợ lý AI trả lời theo quy định của công ty." /></div>}
      </div>
    </KhungUngDung>
  );
}
