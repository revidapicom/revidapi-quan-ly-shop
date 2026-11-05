/**
 * Dữ liệu mẫu cho bộ công cụ bán hàng: để khách bấm một nút là thấy ứng dụng chạy thật,
 * không phải tự gõ. Chỉ ghi vào trình duyệt của chính người bấm.
 */
import { ghi, docHet, xoa, type LienHe, type CoHoi, type Viec, type GhiChu } from './crm-db';
import * as erp from './erp-db';
import * as ns from './nhan-su-db';
import * as vh from './van-hanh-db';

const SP: [string, number, number][] = [
  ['Bánh kem sinh nhật 16cm Vani', 280000, 125000],
  ['Bánh kem sinh nhật 20cm Socola', 390000, 175000],
  ['Croissant bơ', 35000, 14000],
  ['Tiramisu', 75000, 31000],
  ['Trà đào cam sả', 39000, 11000],
];

/** CSV đơn hàng 30 ngày gần nhất, cột giống tệp xuất từ Shopee. Số giả lập nhưng ổn định giữa các lần bấm. */
export function csvMau(): string {
  const dong = ['Ngày đặt hàng,Tên sản phẩm,Số lượng,Thành tiền,Giá vốn'];
  let hat = 7;
  const ngau = () => { hat = (hat * 9301 + 49297) % 233280; return hat / 233280; };
  const homNay = new Date();
  for (let d = 29; d >= 0; d--) {
    const ngay = new Date(homNay.getTime() - d * 86400000).toISOString().slice(0, 10);
    const soDon = 2 + Math.floor(ngau() * (d < 10 ? 7 : 4));
    for (let i = 0; i < soDon; i++) {
      const [ten, gia, von] = SP[Math.floor(ngau() * SP.length)];
      const sl = 1 + Math.floor(ngau() * 3);
      dong.push(`${ngay},"${ten}",${sl},${gia * sl},${von * sl}`);
    }
  }
  return dong.join('\n');
}

export const AI_MAU: Record<string, Record<string, string>> = {
  'mo-ta-san-pham': {
    ten: 'Bánh kem sinh nhật 16cm vị Socola', san: 'Shopee',
    dac: 'Cốt bông lan socola đen 55%, kem whipping Rich ít ngọt, trang trí dâu Đà Lạt, viết chữ miễn phí. Đặt trước 4 giờ, giao nội thành trong 2 giờ.',
    khach: 'người đặt bánh sinh nhật cho gia đình, văn phòng',
  },
  'tra-loi-danh-gia': {
    shop: 'Tiệm bánh Mây', giong: 'Thân thiện, gần gũi', uuDai: 'mã giảm 10% cho đơn sau',
    dg: '1 sao — giao trễ 1 tiếng, kem bị chảy một góc.\n\n5 sao — bánh mềm, kem không ngắt, cả nhà khen!\n\n3 sao — bánh ngon nhưng chữ viết hơi lệch.',
  },
  'kich-ban-live': {
    sp: 'Bánh kem 16cm Vani – 280k – kem ít ngọt, viết chữ miễn phí\nCroissant bơ – 35k – bơ Pháp, nướng mỗi sáng\nTiramisu – 75k – mascarpone, cà phê Robusta',
    tg: '60 phút', kenh: 'TikTok Live', kh: 'freeship nội thành đơn từ 300k, tặng 1 croissant cho 20 đơn bánh kem đầu',
  },
};

/** Nạp toàn bộ mẫu. Không ghi đè dữ liệu khách đã có: CRM chỉ nạp khi đang trống. */
export async function napMau(): Promise<string> {
  const ngay = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  let crm = 'CRM đã có dữ liệu — giữ nguyên';
  if (!(await docHet<LienHe>('lienHe')).length) {
    const t = Date.now();
    const kh: [string, string, string, string, string[]][] = [
      ['mau-1', 'Chị Lan Anh', '0901 234 567', 'Quán cà phê Lan Anh', ['sỉ', 'thân thiết']],
      ['mau-2', 'Anh Minh Tuấn', '0912 888 321', 'Công ty Tuấn Minh', ['B2B']],
      ['mau-3', 'Chị Hồng Nhung', '0987 456 123', '', ['lẻ']],
      ['mau-4', 'Anh Quốc Bảo', '0933 222 777', 'Quán cà phê Bảo Bảo', ['B2B', 'mới']],
    ];
    for (const [id, ten, sdt, congTy, nhan] of kh)
      await ghi<LienHe>('lienHe', { id, ten, sdt, email: '', congTy, nhan, ghiChu: 'Dữ liệu mẫu — xoá thoải mái.', tao: t, sua: t });
    const ch: [string, string, CoHoi['giaiDoan'], number, number][] = [
      ['Giao croissant mỗi sáng cho quán', 'mau-1', 'bao-gia', 9000000, 10],
      ['Hộp quà Trung thu 80 nhân viên', 'mau-2', 'thuong-luong', 26000000, 14],
      ['Bánh ngọt cho quán Bảo Bảo', 'mau-4', 'moi', 6000000, 21],
      ['Bánh kem 20cm sinh nhật bé', 'mau-3', 'thang', 390000, -3],
    ];
    let i = 0;
    for (const [ten, lienHeId, giaiDoan, giaTri, han] of ch)
      await ghi<CoHoi>('coHoi', { id: 'mau-ch-' + ++i, ten, lienHeId, giaiDoan, giaTri, ngayChot: ngay(han), thuTu: i, tao: t, sua: t });
    await ghi<Viec>('viec', { id: 'mau-v-1', doiTuong: 'mau-1', noiDung: 'Gửi báo giá croissant giao sáng', han: ngay(1), xong: false, tao: t });
    await ghi<Viec>('viec', { id: 'mau-v-2', doiTuong: 'mau-2', noiDung: 'Gửi mẫu hộp quà cho anh Tuấn', han: ngay(3), xong: false, tao: t });
    await ghi<GhiChu>('ghiChu', { id: 'mau-g-1', doiTuong: 'mau-2', noiDung: 'Cần in logo lên hộp, giao trước 15/11.', tao: t });
    crm = '4 khách, 4 cơ hội, 2 việc';
  }
  const kho = await napErpMau();
  const vanHanh = await napVanHanhMau();
  try {
    if (!localStorage.getItem('bao-gia-shop'))
      localStorage.setItem('bao-gia-shop', JSON.stringify({ ten: 'Tiệm bánh Mây', dc: '12 Nguyễn Trãi, Q.1, TP.HCM', sdt: '0909 000 111', stk: 'VCB 0123456789 — Tiệm bánh Mây' }));
    for (const [k, v] of Object.entries(AI_MAU)) if (!localStorage.getItem('ud-' + k)) localStorage.setItem('ud-' + k, JSON.stringify(v));
  } catch { /* bỏ qua */ }
  try { localStorage.setItem(CO_MAU, '1'); } catch { /* bỏ qua */ }
  return crm + '; ' + kho + '; ' + vanHanh;
}

/** Cờ "đang xem dữ liệu mẫu" để hiện nút xoá mẫu. */
export const CO_MAU = 'ban-hang-dang-xem-mau';

/** Xoá đúng phần mẫu (id bắt đầu bằng "mau-" và mọi thứ dính vào nó), giữ nguyên dữ liệu khách tự nhập. */
export async function xoaMau(): Promise<void> {
  const la = (id?: string) => !!id && id.startsWith('mau-');
  for (const kho of ['lienHe', 'coHoi', 'viec', 'ghiChu'] as const)
    for (const x of await docHet<{ id: string }>(kho)) if (la(x.id)) await xoa(kho, x.id);
  const don = (await erp.docHet<erp.DonHang>('donHang')).filter((d) => la(d.id));
  for (const d of don) await erp.xoa('donHang', d.id);
  for (const p of await erp.docHet<erp.PhieuKho>('phieuKho')) if (la(p.spId)) await erp.xoa('phieuKho', p.id);
  for (const c of await erp.docHet<erp.ThuChi>('thuChi')) if (la(c.id) || la(c.donId)) await erp.xoa('thuChi', c.id);
  for (const p of await erp.docHet<erp.SanPham>('sanPham')) if (la(p.id)) await erp.xoa('sanPham', p.id);
  for (const k of ['nhanVien', 'chamCong', 'bangLuong'] as const)
    for (const x of await ns.docHet<{ id: string; nvId?: string }>(k)) if (la(x.id) || la(x.nvId)) await ns.xoa(k, x.id);
  for (const k of ['duAn', 'congViec', 'donDuyet', 'hoiThoai', 'taiLieu', 'lichHop'] as const)
    for (const x of await vh.docHet<{ id: string }>(k)) if (la(x.id)) await vh.xoa(k, x.id);
  try { localStorage.removeItem(CO_MAU); } catch { /* bỏ qua */ }
}

/** Shop chưa có gì: chưa có khách và chưa có mã hàng. */
export async function dangTrong(): Promise<boolean> {
  return !(await docHet<LienHe>('lienHe')).length && !(await erp.docHet<erp.SanPham>('sanPham')).length;
}

/** ERP mẫu: 5 mã hàng nhập từ 20 ngày trước, ~2 đơn/ngày trong 14 ngày, vài chi phí. Chỉ nạp khi kho trống. */
async function napErpMau(): Promise<string> {
  if ((await erp.docHet<erp.SanPham>('sanPham')).length) return 'kho đã có hàng — giữ nguyên';
  const ngay = (n: number) => { const d = new Date(Date.now() + n * 86400000); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const t = Date.now();
  // Bánh kem, đồ uống làm theo đơn: tồn 0, ngưỡng 0 (không báo sắp hết). Croissant, tiramisu nướng sẵn.
  const nhap = [0, 0, 80, 15, 0];
  const sp: erp.SanPham[] = SP.map(([ten, giaBan, giaVon], i) => ({
    id: 'mau-sp-' + (i + 1), ma: 'SP' + String(i + 1).padStart(3, '0'), ten, dvt: i === 4 ? 'ly' : 'cái', nhom: i < 2 ? 'Bánh kem sinh nhật' : i === 4 ? 'Đồ uống' : 'Bánh ngọt',
    giaVon, giaBan, ton: nhap[i], tonMin: nhap[i] ? (i === 3 ? 20 : 10) : 0, tao: t, sua: t,
  }));
  for (const p of sp) {
    await erp.ghi('sanPham', p);
    if (!p.ton) continue;
    await erp.ghi<erp.PhieuKho>('phieuKho', { id: erp.taoId(), ngay: ngay(-20), loai: 'nhap', spId: p.id, sl: p.ton, gia: p.giaVon, tonSau: p.ton, ghiChu: 'Hàng mẫu', tao: t });
    await erp.ghi<erp.ThuChi>('thuChi', { id: 'mau-tc-' + p.id, ngay: ngay(-20), loai: 'chi', soTien: p.ton * p.giaVon, hangMuc: 'Nhập hàng', ghiChu: `${p.ton} ${p.dvt} ${p.ten}`, tao: t });
  }
  for (const [n, tien, hm] of [[-14, 3000000, 'Mặt bằng'], [-9, 800000, 'Quảng cáo'], [-2, 650000, 'Quảng cáo'], [0, 120000, 'Phí ship']] as const)
    await erp.ghi<erp.ThuChi>('thuChi', { id: 'mau-tc-' + n, ngay: ngay(n), loai: 'chi', soTien: tien, hangMuc: hm, ghiChu: 'Mẫu', tao: t });
  const khach: [string, string, string][] = [['mau-1', 'Chị Lan Anh', '0901 234 567'], ['mau-3', 'Chị Hồng Nhung', '0987 456 123'], ['', 'Khách lẻ', ''], ['mau-4', 'Anh Quốc Bảo', '0933 222 777']];
  let so = 0, h = 7;
  const r = () => { h = (h * 9301 + 49297) % 233280; return h / 233280; };
  for (let n = -13; n <= 0; n++) {
    for (let k = 0; k < 1 + Math.floor(r() * 3); k++) {
      const [lienHeId, tenKhach, sdt] = khach[Math.floor(r() * khach.length)];
      const a = sp[Math.floor(r() * 5)], b = sp[Math.floor(r() * 5)];
      const dong = [{ spId: a.id, ten: a.ten, sl: 1 + Math.floor(r() * 2), gia: a.giaBan, giaVon: a.giaVon }];
      if (b.id !== a.id && r() > 0.5) dong.push({ spId: b.id, ten: b.ten, sl: 1, gia: b.giaBan, giaVon: b.giaVon });
      const d: erp.DonHang = { id: 'mau-dh-' + (so + 1), so: 'DH' + String(++so).padStart(4, '0'), ngay: ngay(n), lienHeId, tenKhach, sdt, dong, giam: 0, phiShip: 0,
        thanhToan: lienHeId === 'mau-1' && r() > 0.4 ? 'cong-no' : r() > 0.5 ? 'chuyen-khoan' : 'tien-mat', daThu: 0, trangThai: 'xong', ghiChu: '', tao: t + so };
      d.daThu = d.thanhToan === 'cong-no' ? 0 : erp.tongDon(d);
      await erp.taoDon(d, true);
    }
  }
  return `5 mã hàng, ${so} đơn bán 14 ngày, sổ quỹ`;
}

/** Nhân sự + vận hành mẫu: 3 nhân viên, chấm công 10 ngày, 1 dự án 5 việc, 2 đơn chờ duyệt, 2 hội thoại, 1 SOP, 1 cuộc họp. */
async function napVanHanhMau(): Promise<string> {
  if ((await ns.docHet<ns.NhanVien>('nhanVien')).length) return 'nhân sự đã có — giữ nguyên';
  const t = Date.now();
  const ngay = (n: number) => { const d = new Date(t + n * 86400000); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const nv: ns.NhanVien[] = [
    ['mau-nv-1', 'Trần Thu Hà', 'Quản lý cửa hàng', 'Vận hành', 9000000, 500000],
    ['mau-nv-2', 'Lê Minh Quân', 'Thợ bánh chính', 'Sản xuất', 8000000, 300000],
    ['mau-nv-3', 'Phạm Ngọc Lan', 'Marketing', 'Marketing', 7500000, 300000],
  ].map(([id, ten, chucVu, phongBan, luong, phuCap], i) => ({ id: String(id), ma: 'NV0' + (i + 1), ten: String(ten), sdt: '', chucVu: String(chucVu), phongBan: String(phongBan), ngayVao: ngay(-200), kieuLuong: 'thang', luong: Number(luong), phuCap: Number(phuCap), baoHiem: 0, nghi: false, ghiChu: '', tao: t + i }));
  for (const x of nv) await ns.ghi('nhanVien', x);
  for (let d = -10; d < 0; d++) { const n = ngay(d); if (ns.laChuNhat(n)) continue; for (const x of nv) await ns.ghi('chamCong', { id: `${x.id}|${n}`, nvId: x.id, ngay: n, tt: d === -3 && x.id === 'mau-nv-2' ? 'muon' : 'di', gio: 0, tangCa: 0 }); }
  await vh.ghi('duAn', { id: 'mau-da-1', ten: 'Khuyến mãi 11/11', mau: '#ea580c', tao: t });
  const viec: [string, string, vh.TrangThaiViec, number, vh.CongViec['uuTien']][] = [
    ['Chọn 5 bánh giảm giá', 'mau-nv-1', 'xong', -2, 'cao'], ['Thiết kế banner Facebook', 'mau-nv-3', 'dang-lam', 2, 'cao'],
    ['Viết 3 bài đăng giới thiệu', 'mau-nv-3', 'can-lam', 4, 'vua'], ['Nhắn khách cũ báo khuyến mãi', 'mau-nv-2', 'can-lam', -1, 'vua'], ['Kiểm kho nguyên liệu trước đợt sale', 'mau-nv-1', 'cho-duyet', 3, 'vua']];
  for (const [i, [ten, nguoiId, tt, h, uuTien]] of viec.entries()) await vh.ghi('congViec', { id: 'mau-cv-' + i, duAnId: 'mau-da-1', ten, moTa: '', nguoiId, han: ngay(h), uuTien, tt, tao: t + i, xong: tt === 'xong' ? t : undefined });
  await vh.ghi('donDuyet', { id: 'mau-dd-1', loai: 'nghi-phep', nguoiId: 'mau-nv-2', tu: ngay(5), den: ngay(6), soTien: 0, gio: 0, lyDo: 'Về quê dự đám cưới em gái.', tt: 'cho', yKien: '', tao: t });
  await vh.ghi('donDuyet', { id: 'mau-dd-2', loai: 'de-nghi-chi', nguoiId: 'mau-nv-3', tu: ngay(0), den: ngay(0), soTien: 1500000, gio: 0, lyDo: 'Chạy quảng cáo Facebook đợt 11/11.', tt: 'cho', yKien: '', tao: t + 1 });
  await vh.ghi('hoiThoai', { id: 'mau-ht-1', kenh: 'zalo', ten: 'Chị Mai', lienHeId: '', nguoiId: 'mau-nv-2', tt: 'moi', tin: [{ tu: 'khach', chu: 'Shop ơi đặt bánh kem 16cm socola giao 5h chiều nay kịp không?', luc: t }], sua: t });
  await vh.ghi('hoiThoai', { id: 'mau-ht-2', kenh: 'facebook', ten: 'Anh Tuấn', lienHeId: '', nguoiId: '', tt: 'xong', tin: [{ tu: 'khach', chu: 'Đặt 2 hộp croissant nhé', luc: t - 3600000 }, { tu: 'shop', chu: 'Dạ shop lên đơn cho anh rồi ạ, mai giao.', luc: t - 3000000 }], sua: t - 3000000 });
  await vh.ghi('taiLieu', { id: 'mau-tl-1', thuMuc: 'Quy trình', ten: 'Đổi trả hàng', noiDung: '## Đổi trả bánh\n1. Bánh lỗi (chảy kem, sai chữ, sai vị): báo trong 2 giờ kèm ảnh.\n2. Lỗi do tiệm: làm lại hoặc hoàn tiền, miễn phí ship.\n3. Khách đổi ý sau khi đã làm bánh: không hoàn.\n4. Quản lý cửa hàng duyệt trước khi hoàn tiền.', sua: t });
  await vh.ghi('lichHop', { id: 'mau-lh-1', ten: 'Họp chuẩn bị 11/11', ngay: ngay(1), gio: '09:00', phut: 30, diaDiem: 'Cửa hàng', nguoiIds: nv.map((x) => x.id), ghiChu: '', bienBan: '', tao: t });
  return '3 nhân viên, 5 việc, 2 đơn chờ duyệt, 2 hội thoại';
}
