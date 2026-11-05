import { useEffect, useState } from 'react';
import KhungLocal from './KhungLocal';
import { o, the, nut, nutVien, nutNho } from '../pages/dashboard/ung-dung/erp-ui';
import { docKetNoi, dongBoNgay, mayChu } from '../lib/dong-bo';
import { docExcel, laExcel, type SheetCsv } from '../lib/excel';
import { nhapDonExcel, tachCsv } from '../lib/nhap-don-excel';
import { taoId, docHet as docErp } from '../lib/erp-db';
import { docHet, ghi, type TaiLieu } from '../lib/van-hanh-db';
import { docHet as docCrm } from '../lib/crm-db';
import { docTepTaiLieu, NHAN_TEP, TEP_TOI_DA } from '../lib/tai-lieu';

/**
 * Một chỗ nạp mọi dữ liệu: thả cả thư mục hồ sơ thì tự chia — bảng đơn hàng vào Đơn, danh mục sản phẩm vào Kho,
 * danh sách khách vào Khách hàng; PDF/Word và bảng không nhận ra vào Tài liệu nội bộ (chatbot đọc được).
 * Google Sheet (công khai hoặc riêng tư qua Apps Script) và thư mục Google Drive cũng ở đây.
 */
const bo = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

type Loai = 'don' | 'sanPham' | 'lienHe' | '';
function nhanRa(sh: SheetCsv): Loai {
  for (const h of tachCsv(sh.csv).slice(0, 10)) {
    const c = ' ' + h.map(bo).join(' | ') + ' ';
    const co = (...t: string[]) => t.some((x) => c.includes(x));
    if (co('ma don', 'order id') && co('san pham', 'product') && co('so luong', 'quantity')) return 'don';
    if (co('gia ban', 'gia von') && co('ten san pham', 'ten hang', 'ma sp') && !co('ma don')) return 'sanPham';
    if (co(' sdt ', 'dien thoai') && co('ho ten', 'khach hang', 'ten khach') && !co('ma nv', 'san pham', 'ma don', 'chuc vu')) return 'lienHe';
  }
  return '';
}

export default function NapDuLieu() {
  const [k, setK] = useState(docKetNoi);
  useEffect(() => { const f = () => setK(docKetNoi()); addEventListener('revidapi-quyen', f); return () => removeEventListener('revidapi-quyen', f); }, []);
  const chu = !!k && k.vai !== 'nv';
  const [dang, setDang] = useState('');
  const [bao, setBao] = useState<string[]>([]);
  const [sheet, setSheet] = useState(''); const [loai, setLoai] = useState('sanPham');
  const [script, setScript] = useState<{ script: string; tamThoi: boolean } | null>(null);
  const [drive, setDrive] = useState(''); const [goiY, setGoiY] = useState<string[]>([]);
  useEffect(() => { if (chu) mayChu<{ drive?: string; driveGoiY?: string[] }>('/api/erp/dem').then((d) => { setDrive(d.drive || d.driveGoiY?.[0] || ''); setGoiY(Array.isArray(d.driveGoiY) ? d.driveGoiY : []); }, () => {}); }, [chu]);

  // Bộ não: đếm và xem lại những gì đã nạp, tìm thử trong tài liệu như chatbot sẽ đọc.
  const [kho, setKho] = useState<{ sp: number; kh: number; don: number; tl: TaiLieu[] } | null>(null);
  const [tim, setTim] = useState('');
  const xemKho = () => void Promise.all([docErp('sanPham'), docCrm('lienHe'), docErp('donHang'), docHet<TaiLieu>('taiLieu')])
    .then(([sp, kh, don, tl]) => setKho({ sp: sp.length, kh: kh.length, don: don.length, tl: tl.sort((a, b) => b.sua - a.sua) }), () => {});
  useEffect(() => { xemKho(); const t = setInterval(xemKho, 4000); return () => clearInterval(t); }, []); // dữ liệu từ máy chủ về sau vài giây

  const lam = async (ten: string, f: () => Promise<string[]>) => {
    setDang(ten); setBao([]);
    try { setBao(await f()); } catch (e) { setBao([e instanceof Error ? e.message : String(e)]); } finally { setDang(''); xemKho(); }
  };

  const napTep = (ds0: FileList | null) => lam('tep', async () => {
    const ds = [...(ds0 || [])].filter((f) => f.size <= TEP_TOI_DA && NHAN_TEP.split(',').some((d) => f.name.toLowerCase().endsWith(d)));
    if (!ds.length) return ['Không có tệp đọc được (Excel, PDF, Word, PowerPoint, txt, md, csv).'];
    const kq = { don: 0, sanPham: 0, lienHe: 0, taiLieu: 0, loi: [] as string[] };
    const cu = await docHet<TaiLieu>('taiLieu');
    const donCho: SheetCsv[] = [];
    for (const [i, f] of ds.entries()) {
      setBao([`Đang đọc ${i + 1}/${ds.length}: ${f.name}`]);
      try {
        let conLai = true;
        if (laExcel(f.name) || /\.csv$/i.test(f.name)) {
          const sheets = laExcel(f.name) ? await docExcel(f) : [{ ten: f.name, csv: await f.text(), soDong: 0 }];
          const theo = { don: [] as SheetCsv[], sanPham: [] as SheetCsv[], lienHe: [] as SheetCsv[] };
          for (const s of sheets) { const l = nhanRa(s); if (l) theo[l].push(s); }
          donCho.push(...theo.don); // đơn nạp sau cùng, khi danh mục hàng đã về, để khớp đúng mã sản phẩm
          for (const l of ['sanPham', 'lienHe'] as const) for (const s of theo[l]) {
            if (!chu) { kq.loi.push(`${f.name}: bảng ${l === 'sanPham' ? 'hàng hoá' : 'khách hàng'} cần máy chủ — bấm Kết nối trước.`); continue; }
            kq[l] += (await mayChu<{ so: number }>('/api/erp/nhap-csv', { csv: s.csv, loai: l })).so;
          }
          conLai = !theo.don.length && !theo.sanPham.length && !theo.lienHe.length;
        }
        if (conLai) {
          const duong = (f.webkitRelativePath || '').split('/').slice(0, -1);
          const thuMuc = 'Tệp/' + (duong.join('/') || 'Tải lên'), ten = f.name.replace(/\.[^.]+$/, '');
          const t = await docTepTaiLieu(f);
          await ghi('taiLieu', { id: cu.find((x) => x.thuMuc === thuMuc && x.ten === ten)?.id || taoId(), thuMuc, ten, noiDung: t.trang.join('\n\n'), sua: Date.now() });
          kq.taiLieu++;
        }
      } catch (e) { kq.loi.push(`${f.name}: ${e instanceof Error ? e.message : e}`); }
    }
    if (donCho.length) {
      if (chu && kq.sanPham) { // chờ danh mục vừa nạp lên máy chủ đồng bộ về trình duyệt
        setBao(['Đang khớp đơn với danh mục hàng…']); dongBoNgay();
        for (let i = 0; i < 40 && (await docErp<{ id: string }>('sanPham')).length < kq.sanPham; i++) await new Promise((r) => setTimeout(r, 500));
      }
      try { kq.don += (await nhapDonExcel(donCho)).moi; } catch (e) { kq.loi.push(e instanceof Error ? e.message : String(e)); }
    }
    if (chu) dongBoNgay();
    const so = (n: number) => n.toLocaleString('vi-VN');
    return [
      `Đã nạp ${ds.length} tệp: ${so(kq.don)} đơn mới (chờ duyệt ở Đơn bán hàng), ${so(kq.sanPham)} mặt hàng, ${so(kq.lienHe)} khách hàng, ${so(kq.taiLieu)} tài liệu nội bộ.`,
      ...kq.loi.slice(0, 8), ...(kq.loi.length > 8 ? [`…và ${kq.loi.length - 8} lỗi khác.`] : []),
    ];
  });

  const nhapSheet = () => lam('sheet', async () => {
    const r = await mayChu<{ so: number }>('/api/erp/sheet', { link: sheet, loai }); dongBoNgay();
    return [`Đã nhập ${r.so} dòng. Máy chủ kéo lại Sheet này 5 phút một lần: sửa, thêm hay xoá dòng trên Sheet thì app đổi theo.`];
  });
  const layScript = () => lam('script', async () => { setScript(await mayChu<{ script: string; tamThoi: boolean }>(`/api/erp/sheet-script?loai=${loai}`)); return []; });
  const quetDrive = () => lam('drive', async () => { const r = await mayChu<{ so: number }>('/api/erp/drive', { thuMuc: drive }); dongBoNgay(); return [`Đã đọc ${r.so} tệp từ Drive vào Tài liệu nội bộ. Máy chủ quét lại thư mục này 5 phút một lần.`]; });

  return (
    <KhungLocal duong="/nap-du-lieu" tieuDe="Nạp dữ liệu">
      <div className="max-w-4xl grid grid-cols-[minmax(0,1fr)] gap-4">
        {bao.length > 0 && <div className={the + ' p-3 text-sm grid gap-1'} role="status">{bao.map((x, i) => <p key={i} className={i ? 'text-rose-600' : ''}>{x}</p>)}</div>}

        {kho && <BoNao kho={kho} tim={tim} setTim={setTim} />}

        <section className={the + ' p-4 grid gap-3'}>
          <h2 className="font-semibold"><i className="ri-folder-upload-line text-emerald-600" /> Thả cả thư mục hồ sơ</h2>
          <p className="text-sm text-gray-500">App tự chia: bảng đơn hàng vào Đơn bán hàng, danh mục sản phẩm (có cột giá bán / giá vốn) vào Kho hàng, danh sách khách (họ tên + SĐT) vào Khách hàng. PDF, Word và các bảng khác vào Tài liệu nội bộ để chatbot và trợ lý đọc. Nạp lại cùng tệp không sinh bản trùng.</p>
          <div className="flex flex-wrap gap-2">
            <label className={nut + ' cursor-pointer' + (dang ? ' opacity-40 pointer-events-none' : '')}><i className="ri-folder-open-line" /> Chọn thư mục<input type="file" hidden {...{ webkitdirectory: '' }} onChange={(e) => { void napTep(e.target.files); e.target.value = ''; }} /></label>
            <label className={nutVien + ' cursor-pointer' + (dang ? ' opacity-40 pointer-events-none' : '')}><i className="ri-file-add-line" /> Chọn tệp<input type="file" multiple hidden accept={NHAN_TEP} onChange={(e) => { void napTep(e.target.files); e.target.value = ''; }} /></label>
          </div>
        </section>

        {!chu ? (
          <section className={the + ' p-4 text-sm text-gray-500'}>Google Sheet và Google Drive cần máy chủ Kênh Chat đang chạy trên máy này. <a href="#/ket-noi" className="text-emerald-700 underline">Kết nối</a></section>
        ) : (<>
          <section className={the + ' p-4 grid gap-2'}>
            <h2 className="font-semibold"><i className="ri-file-excel-2-line text-emerald-600" /> Google Sheet — tự cập nhật</h2>
            <p className="text-sm text-gray-500">Dòng đầu là tên cột: mã, tên, giá bán, giá vốn, tồn (hàng hoá) hoặc họ tên, SĐT, email (khách hàng). Sửa, thêm, xoá dòng trên Sheet thì app đổi theo; hàng bạn tự thêm trong app không bị đụng.</p>
            <div className="flex flex-wrap gap-2">
              <input className={o + ' flex-1 basis-64 min-w-0'} value={sheet} onChange={(e) => setSheet(e.target.value)} placeholder="Link Sheet chia sẻ “Bất kỳ ai có đường liên kết”" />
              <select className={o + ' w-auto'} value={loai} onChange={(e) => { setLoai(e.target.value); setScript(null); }} aria-label="Loại dữ liệu"><option value="sanPham">Hàng hoá</option><option value="lienHe">Khách hàng</option></select>
              <button className={nut} disabled={!sheet.trim() || !!dang} onClick={() => void nhapSheet()}>{dang === 'sheet' ? 'Đang nhập…' : 'Nhập'}</button>
            </div>
            <details className="text-sm" onToggle={(e) => { if ((e.target as HTMLDetailsElement).open && !script) void layScript(); }}>
              <summary className="cursor-pointer text-gray-600 dark:text-gray-300">Sheet riêng tư, không muốn chia sẻ công khai?</summary>
              <ol className="list-decimal pl-5 mt-2 grid gap-1 text-gray-600 dark:text-gray-300">
                <li>Mở Sheet → Tiện ích mở rộng → Apps Script. Xoá mã có sẵn, dán mã dưới đây, bấm Lưu.</li>
                <li>Chọn hàm <b>caiDat</b> ở thanh trên → Chạy → cho phép quyền. Từ đó mỗi lần sửa Sheet (và 5 phút một lần) dữ liệu tự gửi về máy này.</li>
              </ol>
              {script && <>
                {script.tamThoi && <p className="mt-2 text-amber-700">Máy chưa có tên miền riêng: địa chỉ nhận đổi mỗi khi Kênh Chat khởi động lại, khi đó lấy lại mã ở đây và dán đè.</p>}
                <div className="flex justify-end mt-2"><button className={nutNho} onClick={() => void navigator.clipboard.writeText(script.script)}>Chép mã</button></div>
                <pre className="mt-1 max-h-64 overflow-auto rounded-lg bg-gray-50 dark:bg-gray-800 p-3 text-xs">{script.script}</pre>
              </>}
            </details>
          </section>

          <section className={the + ' p-4 grid gap-2'}>
            <h2 className="font-semibold"><i className="ri-google-drive-line text-sky-600" /> Thư mục Google Drive</h2>
            <p className="text-sm text-gray-500">Thư mục trong Google Drive cho máy tính. Tệp .txt, .md, .csv vào Tài liệu nội bộ; máy chủ quét lại 5 phút một lần.</p>
            <div className="flex flex-wrap gap-2">
              <input className={o + ' flex-1 basis-64 min-w-0 font-mono text-xs'} value={drive} onChange={(e) => setDrive(e.target.value)} placeholder="/Users/ban/Library/CloudStorage/GoogleDrive-…/My Drive/Cong ty" list="drive-goi-y" />
              <datalist id="drive-goi-y">{goiY.map((x) => <option key={x} value={x} />)}</datalist>
              <button className={nut} disabled={!drive.trim() || !!dang} onClick={() => void quetDrive()}>{dang === 'drive' ? 'Đang đọc…' : 'Đọc thư mục'}</button>
            </div>
          </section>
        </>)}
      </div>
    </KhungLocal>
  );
}

type Kho = { sp: number; kh: number; don: number; tl: TaiLieu[] };
function BoNao({ kho, tim, setTim }: { kho: Kho; tim: string; setTim: (s: string) => void }) {
  const so = (n: number) => n.toLocaleString('vi-VN');
  const thuMuc = new Map<string, number>(); for (const t of kho.tl) thuMuc.set(t.thuMuc, (thuMuc.get(t.thuMuc) || 0) + 1);
  const tu = bo(tim).split(' ').filter((x) => x.length > 1);
  const ketQua = !tu.length ? [] : kho.tl.flatMap((t) => t.noiDung.split(/\n\s*\n/).map((doan) => {
    const b = bo(doan); return { t, doan, d: tu.reduce((n, x) => n + (b.includes(x) ? 1 : 0), 0) };
  })).filter((x) => x.d).sort((a, b) => b.d - a.d).slice(0, 5);
  const o4 = (n: number, nhan: string, href: string) => <a href={href} className="rounded-lg border border-gray-200 dark:border-gray-700 p-3 hover:border-emerald-500"><b className="text-xl tabular-nums">{so(n)}</b><span className="block text-xs text-gray-500">{nhan}</span></a>;
  return (
    <section className={the + ' p-4 grid gap-3'}>
      <h2 className="font-semibold"><i className="ri-brain-line text-violet-600" /> Bộ não — dữ liệu app đang có <a href="#/bo-nao" className="ml-2 text-sm font-normal text-violet-600 underline">Mở bản đồ &amp; hỏi AI →</a></h2>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {o4(kho.tl.length, 'tài liệu nội bộ', '#/tai-lieu')}{o4(kho.sp, 'mặt hàng', '#/kho-hang')}{o4(kho.kh, 'khách hàng', '#/crm')}{o4(kho.don, 'đơn hàng', '#/don-hang')}
      </div>
      {thuMuc.size > 0 && <div className="flex flex-wrap gap-1.5 text-xs">{[...thuMuc].map(([m, n]) => <span key={m} className="rounded-full bg-gray-100 dark:bg-gray-800 px-2 py-0.5"><i className="ri-folder-line" /> {m} · {n}</span>)}</div>}
      {kho.tl.length > 0 && <details className="text-sm"><summary className="cursor-pointer text-gray-600 dark:text-gray-300">Tệp nạp gần nhất</summary>
        <ul className="mt-2 grid gap-1">{kho.tl.slice(0, 12).map((t) => <li key={t.id} className="flex justify-between gap-3"><span className="truncate">{t.ten} <span className="text-gray-400">— {t.thuMuc}</span></span><span className="text-gray-400 tabular-nums shrink-0">{so(t.noiDung.length)} ký tự · {new Date(t.sua).toLocaleString('vi-VN')}</span></li>)}</ul>
      </details>}
      <input className={o} value={tim} onChange={(e) => setTim(e.target.value)} placeholder="Tìm thử trong tài liệu, ví dụ: chính sách đổi trả" aria-label="Tìm trong tài liệu" />
      {tu.length > 0 && (ketQua.length ? <ul className="grid gap-2 text-sm">{ketQua.map((x, i) => <li key={i} className="rounded-lg bg-gray-50 dark:bg-gray-800 p-2"><b className="text-xs text-violet-700 dark:text-violet-300">{x.t.ten}</b><p className="line-clamp-3 whitespace-pre-line">{x.doan.slice(0, 400)}</p></li>)}</ul>
        : <p className="text-sm text-amber-700">Chưa có tài liệu nào nhắc tới nội dung này — chatbot sẽ không trả lời được, hãy nạp thêm.</p>)}
    </section>
  );
}
