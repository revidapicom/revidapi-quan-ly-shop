import { Fragment, useMemo, useState } from 'react';

/**
 * Dựng markdown mà model trả về thành chữ đọc được.
 *
 * Vì sao cần: model trả lời bằng markdown — tiêu đề `###`, đậm `**`, danh sách,
 * khối code. Ô chat đang in nguyên văn bằng `whitespace-pre-wrap`, nên khách
 * nhìn thấy đúng những dấu sao và dấu thăng đó. Không phải model trả lời tệ;
 * chỉ là chưa ai dựng nó lên.
 *
 * Vì sao KHÔNG dùng `react-markdown`. Thư viện đó kéo theo cả remark và unified,
 * hơn 50 KB nén cho một việc ở đây chỉ cần sáu quy tắc. Quan trọng hơn: nó mở
 * đường cho HTML thô trong câu trả lời của model, và nội dung do model sinh ra
 * là thứ mình không kiểm soát được. Bộ dựng dưới đây trả về phần tử React chứ
 * KHÔNG dùng `dangerouslySetInnerHTML`, nên mọi chuỗi đều được React thoát —
 * model có cố chèn `<script>` cũng chỉ hiện ra thành chữ.
 *
 * Cố ý KHÔNG làm: bảng, trích dẫn lồng nhau, chú thích, HTML nhúng. Chúng hiếm
 * trong hội thoại thật, và mỗi quy tắc thêm vào là thêm một chỗ dựng sai.
 */

/** Cắt một dòng thành các mảnh: đậm, nghiêng, code, còn lại là chữ thường. */
function mảnh(dong: string, khoa: string) {
  // Thứ tự quan trọng: code trước, vì trong `**` của code không phải là đậm.
  const re = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(\*[^*\n]+\*)|(__[^_\n]+__)/g;
  const ra: React.ReactNode[] = [];
  let cuoi = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(dong)) !== null) {
    if (m.index > cuoi) ra.push(dong.slice(cuoi, m.index));
    const t = m[0];
    if (t.startsWith('`')) {
      ra.push(
        <code key={`${khoa}-${i}`} className="px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800
               border border-gray-200 dark:border-gray-700 text-[13px] font-mono text-gray-800 dark:text-gray-100">
          {t.slice(1, -1)}
        </code>,
      );
    } else if (t.startsWith('**') || t.startsWith('__')) {
      ra.push(<b key={`${khoa}-${i}`} className="font-semibold text-gray-900 dark:text-gray-100">{t.slice(2, -2)}</b>);
    } else {
      ra.push(<em key={`${khoa}-${i}`}>{t.slice(1, -1)}</em>);
    }
    cuoi = m.index + t.length;
    i += 1;
  }
  if (cuoi < dong.length) ra.push(dong.slice(cuoi));
  return ra;
}

function KhoiCode({ ma, ngonNgu }: { ma: string; ngonNgu: string }) {
  const [xong, setXong] = useState(false);
  return (
    <div className="my-2 rounded-xl overflow-hidden border border-gray-800 bg-[#0f1418]">
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-gray-800">
        <span className="text-[11px] font-mono text-gray-500 dark:text-gray-400">{ngonNgu || 'code'}</span>
        <button type="button"
          onClick={() => {
            void navigator.clipboard.writeText(ma);
            setXong(true);
            setTimeout(() => setXong(false), 1600);
          }}
          className="text-[11px] text-gray-400 dark:text-gray-500 hover:text-gray-200">
          <i className={xong ? 'ri-check-line' : 'ri-file-copy-line'} />
          <span className="ml-1">{xong ? 'Đã chép' : 'Chép'}</span>
        </button>
      </div>
      <div className="overflow-x-auto">
        <pre className="px-3 py-2.5 text-[13px] leading-relaxed text-gray-100 font-mono whitespace-pre">
          {ma}
        </pre>
      </div>
    </div>
  );
}

export default function ChuMarkdown({ chu }: { chu: string }) {
  const khoi = useMemo(() => {
    const dong = (chu || '').split('\n');
    const ra: React.ReactNode[] = [];
    let i = 0;
    let ds: string[] = [];      // danh sách đang gom
    let dsSo = false;

    const xaDanhSach = () => {
      if (!ds.length) return;
      const The = dsSo ? 'ol' : 'ul';
      ra.push(
        <The key={`ds-${ra.length}`}
          className={`my-1.5 pl-5 space-y-1 ${dsSo ? 'list-decimal' : 'list-disc'}`}>
          {ds.map((d, k) => <li key={k}>{mảnh(d, `l${ra.length}-${k}`)}</li>)}
        </The>,
      );
      ds = [];
    };

    while (i < dong.length) {
      const d = dong[i];

      // Khối code ```lang … ```
      const mo = d.match(/^\s*```(\w*)/);
      if (mo) {
        xaDanhSach();
        const ngon = mo[1];
        const than: string[] = [];
        i += 1;
        while (i < dong.length && !/^\s*```/.test(dong[i])) {
          than.push(dong[i]);
          i += 1;
        }
        i += 1;      // bỏ dòng ``` đóng
        ra.push(<KhoiCode key={`c-${ra.length}`} ma={than.join('\n')} ngonNgu={ngon} />);
        continue;
      }

      // Bảng | a | b | — model hay chèn dòng trống giữa các hàng nên bỏ qua dòng trống kẹp giữa.
      if (/^\s*\|.*\|/.test(d)) {
        xaDanhSach();
        const hang: string[][] = [];
        while (i < dong.length) {
          if (/^\s*\|.*\|/.test(dong[i])) { hang.push(dong[i].trim().replace(/^\||\|$/g, '').split('|').map((o) => o.trim())); i += 1; }
          else if (!dong[i].trim() && /^\s*\|/.test(dong[i + 1] || '')) i += 1;
          else break;
        }
        const coDau = hang.length > 1 && hang[1].every((o) => /^:?-{2,}:?$/.test(o) || !o);
        const dau = coDau ? hang[0] : null;
        const than = hang.filter((h, k) => !(coDau && k <= 1));
        ra.push(
          <div key={`t-${ra.length}`} className="my-2 overflow-x-auto">
            <table className="text-sm border-collapse min-w-full">
              {dau && <thead><tr>{dau.map((o, k) => <th key={k} className="border border-gray-200 dark:border-gray-700 px-2 py-1 text-left font-semibold bg-gray-50 dark:bg-gray-800">{mảnh(o, `th${ra.length}-${k}`)}</th>)}</tr></thead>}
              <tbody>{than.map((h, r) => <tr key={r}>{h.map((o, k) => <td key={k} className="border border-gray-200 dark:border-gray-700 px-2 py-1 align-top">{mảnh(o, `td${ra.length}-${r}-${k}`)}</td>)}</tr>)}</tbody>
            </table>
          </div>,
        );
        continue;
      }

      // Tiêu đề # .. ######
      const td = d.match(/^\s*(#{1,6})\s+(.*)$/);
      if (td) {
        xaDanhSach();
        const cap = td[1].length;
        // Không dùng h1..h6 thật: chúng nằm trong luồng hội thoại, không phải
        // cấu trúc của trang — dùng thẻ tiêu đề thật là phá mục lục trợ năng.
        const co = cap <= 2 ? 'text-[17px]' : cap === 3 ? 'text-[15.5px]' : 'text-[15px]';
        ra.push(
          <p key={`h-${ra.length}`}
            className={`${co} font-semibold text-gray-900 dark:text-gray-100 mt-3 mb-1 first:mt-0`}>
            {mảnh(td[2], `h${ra.length}`)}
          </p>,
        );
        i += 1;
        continue;
      }

      // Gạch ngang ---
      if (/^\s*([-*_])\1{2,}\s*$/.test(d)) {
        xaDanhSach();
        ra.push(<hr key={`hr-${ra.length}`} className="my-3 border-gray-200 dark:border-gray-700" />);
        i += 1;
        continue;
      }

      // Danh sách: - * • hoặc 1.
      const gach = d.match(/^\s*[-*•]\s+(.*)$/);
      const so = d.match(/^\s*\d+[.)]\s+(.*)$/);
      if (gach || so) {
        const moi = Boolean(so);
        if (ds.length && moi !== dsSo) xaDanhSach();
        dsSo = moi;
        ds.push((gach ? gach[1] : so![1]));
        i += 1;
        continue;
      }

      // Dòng trống đóng danh sách
      if (!d.trim()) {
        xaDanhSach();
        i += 1;
        continue;
      }

      xaDanhSach();
      ra.push(
        <p key={`p-${ra.length}`} className="my-1 whitespace-pre-wrap break-words">
          {mảnh(d, `p${ra.length}`)}
        </p>,
      );
      i += 1;
    }
    xaDanhSach();
    return ra;
  }, [chu]);

  return <div className="min-w-0">{khoi.map((k, i) => <Fragment key={i}>{k}</Fragment>)}</div>;
}
