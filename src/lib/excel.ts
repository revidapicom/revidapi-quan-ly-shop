/**
 * Đọc file Excel (.xlsx) ngay trên trình duyệt → chữ dạng CSV, mỗi sheet một bảng.
 * Thư viện chỉ tải khi khách thật sự thả file Excel (import động), không làm nặng trang.
 * .xls (Excel 97–2003) không đọc được — báo khách lưu lại thành .xlsx.
 */
export type SheetCsv = { ten: string; csv: string; soDong: number };

const o = (v: unknown) => {
  if (v == null) return '';
  const s = v instanceof Date ? v.toISOString().slice(0, 10) : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function laExcel(ten: string) {
  return /\.(xlsx|xlsm|xls)$/i.test(ten);
}

export async function docExcel(f: File): Promise<SheetCsv[]> {
  if (/\.xls$/i.test(f.name)) {
    throw new Error(`${f.name} là Excel đời cũ (.xls). Mở bằng Excel → Lưu thành .xlsx rồi thả lại.`);
  }
  const { default: doc, readSheetNames } = await import('read-excel-file');
  let ten: string[];
  try { ten = await readSheetNames(f); } catch { throw new Error(`Không đọc được ${f.name} — file hỏng hoặc có mật khẩu.`); }
  const ra: SheetCsv[] = [];
  for (const s of ten.slice(0, 20)) {
    let hang: unknown[][];
    // File do công cụ khác tạo (ô chữ "inlineStr") làm thư viện báo lỗi → tự đọc XML.
    try { hang = await doc(f, { sheet: s }); } catch { return docTay(f); }
    const day = hang.filter((h) => h.some((v) => v != null && String(v).trim() !== ''));
    if (!day.length) continue;
    ra.push({ ten: s, csv: day.map((h) => h.map(o).join(',')).join('\n'), soDong: day.length });
  }
  if (!ra.length) throw new Error(`${f.name} không có dữ liệu.`);
  return ra;
}

/** Đọc .xlsx bằng tay: giải nén + đọc XML. Dùng khi read-excel-file không hiểu kiểu ô. */
async function docTay(f: File): Promise<SheetCsv[]> {
  const { unzipSync, strFromU8 } = await import('fflate');
  let z: Record<string, Uint8Array>;
  try { z = unzipSync(new Uint8Array(await f.arrayBuffer())); } catch { throw new Error(`Không đọc được ${f.name} — file hỏng hoặc có mật khẩu.`); }
  const xml = (p: string) => (z[p] ? new DOMParser().parseFromString(strFromU8(z[p]), 'application/xml') : null);
  const chu = (e: Element) => [...e.getElementsByTagName('t')].map((t) => t.textContent || '').join('');
  const ss = [...(xml('xl/sharedStrings.xml')?.getElementsByTagName('si') || [])].map(chu);
  const rels = new Map([...(xml('xl/_rels/workbook.xml.rels')?.getElementsByTagName('Relationship') || [])].map((r) => [r.getAttribute('Id'), r.getAttribute('Target') || '']));
  const cot = (r: string) => [...r.replace(/\d/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
  const ra: SheetCsv[] = [];
  for (const sh of [...(xml('xl/workbook.xml')?.getElementsByTagName('sheet') || [])].slice(0, 20)) {
    const t = rels.get(sh.getAttribute('r:id')) || '';
    const doc = xml(t.startsWith('/') ? t.slice(1) : 'xl/' + t.replace(/^\.\//, ''));
    if (!doc) continue;
    const day: unknown[][] = [];
    for (const r of doc.getElementsByTagName('row')) {
      const h: unknown[] = [];
      for (const c of r.getElementsByTagName('c')) {
        const k = c.getAttribute('t'); const v = c.getElementsByTagName('v')[0]?.textContent ?? '';
        h[cot(c.getAttribute('r') || 'A')] = k === 's' ? ss[Number(v)] : k === 'inlineStr' ? chu(c) : v;
      }
      if (h.some((v) => v != null && String(v).trim() !== '')) day.push(Array.from(h));
    }
    if (day.length) ra.push({ ten: sh.getAttribute('name') || 'Sheet', csv: day.map((h) => h.map(o).join(',')).join('\n'), soDong: day.length });
  }
  if (!ra.length) throw new Error(`${f.name} không có dữ liệu.`);
  return ra;
}
