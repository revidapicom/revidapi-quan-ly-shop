import type { TaiLieu } from '../lib/van-hanh-db';
import { docHet } from '../lib/van-hanh-db';
import { docHet as docErp, tongDon, sapHet as canNhap, type SanPham, type DonHang } from '../lib/erp-db';
import { docHet as docCrm, type LienHe } from '../lib/crm-db';

/** Tri thức công ty dùng chung: phòng ban, tài liệu đã nạp, số liệu bán hàng — Bộ não và phòng chat cùng đọc một nguồn. */
export const bo = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const BO_QUA = new Set('cua cho cac nhung mot duoc trong khong voi nay that cung neu khi thi sau truoc theo hoac nhu tren duoi ngay dung phai moi rang lai the nao gi'.split(' '));
export const tuKhoa = (s: string) => bo(s).split(' ').filter((w) => w.length >= 3 && !BO_QUA.has(w) && !/^\d+$/.test(w));
export const vnd = (n: number) => Math.round(n).toLocaleString('vi-VN') + 'đ';
/** Phòng ban dùng chung cho thanh bên, Bộ não và phòng chat: đúng các nhóm NHOM_LOCAL + phòng Kỹ thuật. Từ khoá (đã bỏ dấu) để xếp tài liệu vào phòng. */
export const PHONG = [
  { id: 'ban', ten: 'Bán hàng', mau: '#16a34a', tu: 'ban hang don hang bao gia gia khuyen mai kho ton nhap xuat hang hoa nguyen lieu kiem ke giao van chuyen nha cung cap sale san pham' },
  { id: 'khach', ten: 'Khách hàng', mau: '#2563eb', tu: 'khach cham soc doi tra khieu nai bao hanh hop chat phan hoi danh gia tu van cam ket chinh sach' },
  { id: 'marketing', ten: 'Marketing', mau: '#e11d48', tu: 'marketing quang cao bai dang noi dung fanpage tiktok anh video thuong hieu seo ra mat livestream' },
  { id: 'tien', ten: 'Tiền & báo cáo', mau: '#d97706', tu: 'ke toan thu chi cong no hoa don thue tai chinh chi phi loi nhuan quy ngan hang bao cao doanh thu ngan sach' },
  { id: 'nguoi', ten: 'Nhân sự & việc', mau: '#7c3aed', tu: 'nhan su nhan vien tuyen dung ca lam cham cong noi quy dao tao luong thuong phep quy trinh cong viec hop dong sop' },
  { id: 'ky-thuat', ten: 'Kỹ thuật', mau: '#0f766e', tu: 'website web code phan mem may tinh hosting ten mien email he thong mat khau bao mat ung dung excel cong thuc script server' },
] as const;
export type IdPhong = (typeof PHONG)[number]['id'];
const TU_PHONG = PHONG.map((p) => new Set(p.tu.split(' ')));
/** Phòng ban cần phối hợp với nhau — vẽ thành đường nối đậm giữa các phòng. */
export const NOI_PHONG: [IdPhong, IdPhong][] = [['ban', 'khach'], ['ban', 'tien'], ['ban', 'marketing'], ['khach', 'marketing'], ['tien', 'nguoi'], ['ky-thuat', 'ban'], ['ky-thuat', 'marketing'], ['ky-thuat', 'khach'], ['nguoi', 'ban']];

export function phongCua(t: TaiLieu): IdPhong {
  const w = tuKhoa(t.ten + ' ' + t.thuMuc + ' ' + t.ten + ' ' + t.noiDung.slice(0, 3000));
  let best = 0, max = 0;
  TU_PHONG.forEach((s, i) => { let n = 0; for (const x of w) if (s.has(x)) n++; if (n > max) { max = n; best = i; } });
  return PHONG[best].id;
}

export type SoLieu = { sp: SanPham[]; kh: number; don: number; dt: number; topSp: { ten: string; dt: number; sl: number }[]; topKh: { ten: string; dt: number; don: number }[] };
export type Doan = { tl: TaiLieu; chu: string; diem: number };
export function tinhSoLieu(sp: SanPham[], kh: LienHe[], don: DonHang[]): SoLieu {
  const ms = new Map<string, { ten: string; dt: number; sl: number }>(), mk = new Map<string, { ten: string; dt: number; don: number }>();
  let dt = 0;
  for (const d of don) {
    if (d.trangThai === 'huy') continue;
    const t = tongDon(d); dt += t;
    const k = d.lienHeId || d.sdt || d.tenKhach || 'le';
    const a = mk.get(k) || { ten: d.tenKhach || 'Khách lẻ', dt: 0, don: 0 }; a.dt += t; a.don++; mk.set(k, a);
    for (const x of d.dong) { const b = ms.get(x.spId || x.ten) || { ten: x.ten, dt: 0, sl: 0 }; b.dt += x.sl * x.gia; b.sl += x.sl; ms.set(x.spId || x.ten, b); }
  }
  const top = <T extends { dt: number }>(m: Map<string, T>) => [...m.values()].sort((a, b) => b.dt - a.dt).slice(0, 10);
  return { sp, kh: kh.length, don: don.length, dt, topSp: top(ms), topKh: top(mk).filter((x) => x.ten !== 'Khách lẻ') };
}

/** Bảng số liệu gọn đưa kèm câu hỏi, để AI trả lời được "bán chạy nhất", "khách lớn nhất"… bằng số thật. */
export function chuSoLieu(s: SoLieu) {
  const sapHet = s.sp.filter(canNhap).slice(0, 15);
  return [`${s.sp.length} mặt hàng · ${s.kh} khách hàng · ${s.don} đơn · tổng doanh thu (trừ đơn huỷ) ${vnd(s.dt)}`,
    'Mặt hàng bán chạy (doanh thu): ' + s.topSp.map((x) => `${x.ten} ${vnd(x.dt)} (${x.sl})`).join('; '),
    'Khách mua nhiều nhất: ' + s.topKh.map((x) => `${x.ten} ${vnd(x.dt)} (${x.don} đơn)`).join('; '),
    'Sắp hết hàng: ' + (sapHet.map((p) => `${p.ten} còn ${p.ton} ${p.dvt}`).join('; ') || 'không có'),
    'Bảng giá: ' + s.sp.slice(0, 80).map((p) => `${p.ten} ${vnd(p.giaBan)}/${p.dvt} tồn ${p.ton}`).join('; '),
  ].join('\n');
}

export function timDoan(ds: TaiLieu[], cau: string, so = 6): Doan[] {
  const tk = [...new Set(tuKhoa(cau))];
  if (!tk.length) return [];
  const ra: Doan[] = [];
  for (const tl of ds) {
    const ten = bo(tl.ten);
    for (const p of tl.noiDung.split(/\n\s*\n|(?<=\.)\s+(?=[A-ZÀ-Ỹ])/).map((x) => x.trim()).filter((x) => x.length > 20)) {
      const b = ' ' + bo(p) + ' ';
      let d = 0; for (const w of tk) { if (b.includes(' ' + w + ' ')) d += 2; else if (b.includes(w)) d += 1; if (ten.includes(w)) d += 0.5; }
      if (d > 0) ra.push({ tl, chu: p.slice(0, 1200), diem: d });
    }
  }
  return ra.sort((a, b) => b.diem - a.diem).slice(0, so);
}
export const HOI_SO_LIEU = /ban chay|doanh thu|khach|mat hang|san pham|don hang|ton kho|sap het|gia ban|bang gia|bao nhieu|top|nhieu nhat/;

/** Gói ngữ cảnh thật cho AI: đoạn tài liệu khớp câu hỏi (ưu tiên tài liệu của phòng) + số liệu bán hàng. */
export async function ngCanhCongTy(cau: string, phong?: IdPhong): Promise<{ chu: string; nguon: string[] }> {
  const [tl, sp, kh, don] = await Promise.all([
    docHet<TaiLieu>('taiLieu').catch(() => [] as TaiLieu[]),
    docErp<SanPham>('sanPham').catch(() => [] as SanPham[]),
    docCrm<LienHe>('lienHe').catch(() => [] as LienHe[]),
    docErp<DonHang>('donHang').catch(() => [] as DonHang[]),
  ]);
  const cuaPhong = phong ? tl.filter((t) => phongCua(t) === phong) : [];
  const doan = [...timDoan(cuaPhong, cau, 3), ...timDoan(tl, cau, 5)].filter((d, i, a) => a.findIndex((x) => x.chu === d.chu) === i).slice(0, 6);
  const nguon = [...new Set(doan.map((d) => d.tl.ten))];
  const dsTl = tl.length ? 'Tài liệu công ty đang có: ' + tl.slice(0, 40).map((t) => t.ten + (phong && phongCua(t) === phong ? ' (phòng bạn)' : '')).join('; ') : 'Công ty chưa nạp tài liệu nào.';
  const so = sp.length || don.length ? '\n\n[Số liệu bán hàng]\n' + chuSoLieu(tinhSoLieu(sp, kh, don)) : '';
  return { chu: dsTl + (doan.length ? '\n\n[Trích tài liệu]\n' + doan.map((d) => `(${d.tl.ten}) ${d.chu}`).join('\n---\n') : '') + so, nguon };
}
