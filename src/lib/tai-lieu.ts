/**
 * Đọc tài liệu và tìm đoạn liên quan — chạy HOÀN TOÀN trên trình duyệt.
 *
 * Dùng cho các ứng dụng Hỏi tài liệu (RAG) và Trích xuất dữ liệu. Nguyên tắc tiết
 * kiệm token: AI không bao giờ đọc nguyên tệp. PDF/Word được bóc chữ ngay trên máy
 * khách (pdf.js, mammoth), cắt đoạn ~700 ký tự, tìm bằng BM25 (đếm từ khoá, miễn
 * phí), và mỗi câu hỏi chỉ gửi vài đoạn khớp nhất.
 *
 * Cùng thuật toán với tro-ly/kenh-chat/kho-tai-lieu.mjs (bản chạy trên VPS).
 */

export const DOAN_TOI_DA = 4;
export const CHU_TOI_DA = 3200;
const DAI_DOAN = 700;
const CHONG_LAP = 120;

export type Doan = { nguon: string; trang?: number; chu: string };
type DoanChiMuc = Doan & { tu: string[] };

export function boDau(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
}

const TU_BO = new Set(('la cua va co cho voi nhung cac mot nay do thi ma de duoc khong '
  + 'toi ban anh chi em minh oi a nhe nha the nao gi sao ko k vay ha').split(' '));

export function tachTu(s: string): string[] {
  return boDau(String(s || '').toLowerCase()).split(/[^a-z0-9]+/).filter((t) => t.length > 1 && !TU_BO.has(t));
}

function catDoan(chu: string): string[] {
  const sach = chu.replace(/\r/g, '').replace(/[ \t]{3,}/g, '  ').replace(/\n{3,}/g, '\n\n').trim();
  const ra: string[] = [];
  for (let i = 0; i < sach.length; i += DAI_DOAN - CHONG_LAP) {
    let doan = sach.slice(i, i + DAI_DOAN);
    const cuoi = Math.max(doan.lastIndexOf('. '), doan.lastIndexOf('\n'));
    if (i + DAI_DOAN < sach.length && cuoi > DAI_DOAN * 0.6) doan = doan.slice(0, cuoi + 1);
    if (doan.trim()) ra.push(doan.trim());
    if (i + DAI_DOAN >= sach.length) break;
  }
  return ra;
}

// ---------------- Đọc tệp ----------------

export type TepDaDoc = { ten: string; trang: string[]; kyTu: number };

const DUOI_CHU = ['txt', 'md', 'csv', 'tsv', 'json', 'html', 'htm', 'xml'];
export const NHAN_TEP = '.pdf,.docx,.xlsx,.xlsm,.pptx,.odt,.ods,.odp,' + DUOI_CHU.map((d) => '.' + d).join(',');
export const TEP_TOI_DA = 60 * 1024 * 1024;

/** Trả chữ theo từng trang (PDF) hoặc một khối (các loại khác). */
export async function docTepTaiLieu(f: File): Promise<TepDaDoc> {
  if (f.size > TEP_TOI_DA) throw new Error(`${f.name} quá 60 MB.`);
  const duoi = f.name.split('.').pop()?.toLowerCase() || '';
  let trang: string[];
  if (duoi === 'pdf') {
    const pdfjs = await import('pdfjs-dist');
    const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise;
    trang = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const tc = await (await doc.getPage(i)).getTextContent();
      trang.push(tc.items.map((x) => ('str' in x ? x.str + (x.hasEOL ? '\n' : ' ') : '')).join(''));
    }
    if (trang.join('').replace(/\s/g, '').length < 50) {
      throw new Error(`${f.name} là PDF ảnh chụp (không có lớp chữ). Dùng bản xuất từ Word/Excel, hoặc gửi ảnh vào ứng dụng Trích xuất để AI đọc ảnh.`);
    }
  } else if (duoi === 'xlsx' || duoi === 'xlsm' || duoi === 'xls') {
    const { docExcel } = await import('./excel');
    trang = (await docExcel(f)).map((s) => `Sheet ${s.ten}:\n${s.csv}`);
  } else if (duoi === 'docx') {
    const mammoth = await import('mammoth');
    const { value } = await mammoth.extractRawText({ arrayBuffer: await f.arrayBuffer() });
    trang = [value];
  } else if (duoi === 'pptx' || duoi === 'odt' || duoi === 'ods' || duoi === 'odp') {
    // PowerPoint và OpenDocument đều là zip chứa XML: lấy chữ trong các thẻ, mỗi slide/sheet một khối.
    const JSZip = (await import('jszip')).default;
    const zip = await JSZip.loadAsync(await f.arrayBuffer());
    const xml = (x: string) => x.replace(/<\/(a:p|text:p|text:h|table:table-row)>/g, '\n').replace(/<(text:tab|text:s)\/?>|<\/table:table-cell>/g, '\t')
      .replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
    if (duoi === 'pptx') {
      const ds = Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => parseInt(a.replace(/\D/g, '')) - parseInt(b.replace(/\D/g, '')));
      trang = await Promise.all(ds.map(async (n, i) => `Slide ${i + 1}:\n` + xml(await zip.file(n)!.async('string'))));
    } else {
      const c = zip.file('content.xml');
      if (!c) throw new Error(`${f.name} không phải tệp OpenDocument hợp lệ.`);
      trang = [xml(await c.async('string'))];
    }
  } else if (DUOI_CHU.includes(duoi) || f.type.startsWith('text/')) {
    let chu = await f.text();
    if (duoi === 'html' || duoi === 'htm') chu = new DOMParser().parseFromString(chu, 'text/html').body.innerText;
    trang = [chu];
  } else {
    throw new Error(`Chưa đọc được tệp .${duoi}. Nhận PDF, Word (.docx), Excel (.xlsx), PowerPoint (.pptx), OpenDocument (.odt/.ods/.odp), txt, md, csv, json, html.`);
  }
  return { ten: f.name, trang, kyTu: trang.reduce((a, t) => a + t.length, 0) };
}

// ---------------- Kho + tìm kiếm BM25 ----------------

export class KhoTaiLieu {
  private doan: DoanChiMuc[] = [];
  private df = new Map<string, number>();
  private dtb = 1;

  constructor(tep: TepDaDoc[] = []) { this.nap(tep); }

  nap(tep: TepDaDoc[]) {
    this.doan = [];
    for (const t of tep) {
      t.trang.forEach((chu, i) => {
        for (const d of catDoan(chu)) {
          this.doan.push({ nguon: t.ten, trang: t.trang.length > 1 ? i + 1 : undefined, chu: d, tu: tachTu(d) });
        }
      });
    }
    this.df = new Map();
    let tong = 0;
    for (const d of this.doan) {
      tong += d.tu.length;
      for (const t of new Set(d.tu)) this.df.set(t, (this.df.get(t) || 0) + 1);
    }
    this.dtb = this.doan.length ? tong / this.doan.length : 1;
  }

  get soDoan() { return this.doan.length; }

  tim(cauHoi: string, toiDa = DOAN_TOI_DA, chuToiDa = CHU_TOI_DA): Doan[] {
    const q = [...new Set(tachTu(cauHoi))];
    if (!q.length || !this.doan.length) return [];
    const N = this.doan.length, k1 = 1.4, b = 0.75;
    const diem = this.doan.map((d) => {
      let s = 0;
      for (const t of q) {
        let f = 0;
        for (const x of d.tu) if (x === t) f++;
        if (!f) continue;
        const n = this.df.get(t) || 0;
        const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
        s += idf * (f * (k1 + 1)) / (f + k1 * (1 - b + b * d.tu.length / this.dtb));
      }
      return { d, s };
    }).filter((x) => {
      // Độ phủ: đoạn phải chứa ≥ 2 từ của câu hỏi, hoặc 1 từ dài (≥ 5 ký tự). Chỉ khớp
      // một từ ngắn ("nay", "gia") là trùng hợp — "giá vàng hôm nay" từng kéo sổ tay vào.
      if (x.s <= 0) return false;
      const co = new Set(x.d.tu);
      const khop = q.filter((w) => co.has(w));
      return khop.length >= Math.min(2, q.length) || khop.some((w) => w.length >= 5);
    }).sort((a, c) => c.s - a.s).slice(0, toiDa);
    const ra: Doan[] = [];
    let con = chuToiDa;
    for (const { d } of diem) {
      if (con <= 100) break;
      ra.push({ nguon: d.nguon, trang: d.trang, chu: d.chu.slice(0, con) });
      con -= d.chu.length;
    }
    return ra;
  }
}

/** Ghép đoạn thành khối "TÀI LIỆU" có đánh số để AI trích nguồn [1], [2]. */
export function khoiTaiLieu(ds: Doan[]): string {
  return ds.map((d, i) => `[${i + 1}] (${d.nguon}${d.trang ? `, trang ${d.trang}` : ''})\n${d.chu}`).join('\n---\n');
}

// ---------------- Lưu trên trình duyệt (IndexedDB) ----------------
// Tài liệu có thể vài chục MB chữ — localStorage (5 MB) không đủ.

function moDb(): Promise<IDBDatabase> {
  return new Promise((ok, hong) => {
    const r = indexedDB.open('revidapi-tai-lieu', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('bo');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => hong(r.error);
  });
}

export async function luuBo(ten: string, tep: TepDaDoc[]): Promise<void> {
  const db = await moDb();
  await new Promise<void>((ok, hong) => {
    const tx = db.transaction('bo', 'readwrite');
    tx.objectStore('bo').put(tep, ten);
    tx.oncomplete = () => ok();
    tx.onerror = () => hong(tx.error);
  });
}

export async function docBo(ten: string): Promise<TepDaDoc[]> {
  try {
    const db = await moDb();
    return await new Promise((ok) => {
      const r = db.transaction('bo').objectStore('bo').get(ten);
      r.onsuccess = () => ok((r.result as TepDaDoc[]) || []);
      r.onerror = () => ok([]);
    });
  } catch {
    return [];   // trình duyệt chặn IndexedDB (ẩn danh) — vẫn dùng được trong phiên
  }
}
