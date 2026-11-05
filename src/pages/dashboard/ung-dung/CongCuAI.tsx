import { useEffect, useRef, useState, type ReactNode } from 'react';
import ChuMarkdown from '../components/ChuMarkdown';
import { listChatModels, type ChatModel } from '../../../lib/chat-api';
import { hoiAI } from '../../../lib/ung-dung';
import KQ_MAU from '../../../lib/ket-qua-ai-mau.json';

/**
 * Khung chung cho các công cụ "điền ô → AI viết": chọn model, nút chạy, dừng, chép kết quả.
 * Mỗi ứng dụng chỉ khai ô nhập và cách dựng prompt.
 */
export type O = { id: string; nhan: string; kieu?: 'chu' | 'dai' | 'chon'; goiY?: string; chon?: string[]; batBuoc?: boolean };

export const lop = 'w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm text-gray-800 dark:text-gray-100 focus:outline-none focus:border-[#2f9e44]';
export const the = 'rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900';

/** Model chat cho ứng dụng: bỏ model miễn phí và model không dùng để trò chuyện (review code…). */
export function useModels(macDinh = 'deepseek-v4-pro') {
  const [models, setModels] = useState<ChatModel[]>([]);
  const [model, setModel] = useState('');
  useEffect(() => {
    void listChatModels().then((c) => {
      const ds = c.data.filter((m) => !m.free && !/review|embed|tts|image/i.test(m.id));
      setModels(ds); setModel(ds.find((m) => m.id === macDinh)?.id || ds[0]?.id || '');
    }).catch(() => {});
  }, [macDinh]);
  return { models, model, setModel };
}

export function ChonModel({ models, model, setModel }: ReturnType<typeof useModels>) {
  return (
    <label className="text-xs text-gray-500 dark:text-gray-400">Model AI
      <select value={model} onChange={(e) => setModel(e.target.value)} className={`${lop} mt-1 !w-auto block`}>
        {models.map((m) => <option key={m.id} value={m.id}>{m.label || m.id}</option>)}
      </select>
    </label>
  );
}

export default function CongCuAI({ o, heThong, dungPrompt, nut, khoa, phu }: {
  o: O[]; heThong: string; dungPrompt: (v: Record<string, string>) => string; nut: string; khoa: string; phu?: ReactNode;
}) {
  const [v, setV] = useState<Record<string, string>>(() => {
    try { return JSON.parse(localStorage.getItem('ud-' + khoa) || '{}'); } catch { return {}; }
  });
  const m = useModels();
  const [ra, setRa] = useState('');
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState('');
  const [chep, setChep] = useState(false);
  const [laMau, setLaMau] = useState(false);
  const mau = (KQ_MAU as Record<string, string>)[khoa];
  const dung = useRef<AbortController | null>(null);

  const doi = (id: string, x: string) => {
    const n = { ...v, [id]: x }; setV(n);
    try { localStorage.setItem('ud-' + khoa, JSON.stringify(n)); } catch { /* bỏ qua */ }
  };
  const thieu = o.filter((x) => x.batBuoc && !(v[x.id] || '').trim()).map((x) => x.nhan);

  async function chay() {
    if (dang || !m.model) return;
    if (thieu.length) { setLoi('Cần điền: ' + thieu.join(', ')); return; }
    setDang(true); setRa(''); setLoi(''); setLaMau(false);
    dung.current = new AbortController();
    try {
      await hoiAI(m.model, [{ role: 'system', content: heThong }, { role: 'user', content: dungPrompt(v) }], dung.current.signal, setRa);
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) setLoi(e instanceof Error ? e.message : 'Lỗi');
    } finally { setDang(false); }
  }

  return (
    <div className="grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-4">
      <div className={`${the} p-4 space-y-3 self-start`}>
        {o.map((x) => (
          <label key={x.id} className="block text-sm text-gray-700 dark:text-gray-200">
            {x.nhan}{x.batBuoc && <span className="text-red-500"> *</span>}
            {x.kieu === 'dai' ? (
              <textarea rows={5} value={v[x.id] || ''} placeholder={x.goiY} onChange={(e) => doi(x.id, e.target.value)} className={`${lop} mt-1`} />
            ) : x.kieu === 'chon' ? (
              <select value={v[x.id] || x.chon?.[0] || ''} onChange={(e) => doi(x.id, e.target.value)} className={`${lop} mt-1`}>
                {x.chon?.map((c) => <option key={c}>{c}</option>)}
              </select>
            ) : (
              <input value={v[x.id] || ''} placeholder={x.goiY} onChange={(e) => doi(x.id, e.target.value)} className={`${lop} mt-1`} />
            )}
          </label>
        ))}
        {phu}
        <div className="flex flex-wrap items-end gap-2 pt-1">
          <ChonModel {...m} />
          {dang
            ? <button type="button" onClick={() => dung.current?.abort()} className="px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-600 text-sm">Dừng</button>
            : <button type="button" onClick={() => void chay()} disabled={!m.model}
                className="px-4 py-2 rounded-lg bg-[#2f9e44] hover:bg-[#2b8a3e] text-white text-sm font-medium disabled:opacity-40">
                <i className="ri-sparkling-line mr-1" />{nut}</button>}
        </div>
        {loi && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{loi}</p>}
      </div>
      <div className={`${the} p-4 min-h-[240px]`}>
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-medium text-gray-800 dark:text-gray-100">{laMau ? 'Kết quả mẫu' : 'Kết quả'}</span>
          {ra && !dang && (
            <button type="button" className="text-xs text-gray-500 hover:text-[#2f9e44]"
              onClick={() => { void navigator.clipboard?.writeText(ra).then(() => { setChep(true); setTimeout(() => setChep(false), 1500); }); }}>
              <i className="ri-file-copy-line mr-1" />{chep ? 'Đã chép' : 'Chép'}</button>
          )}
        </div>
        {ra ? <div className="text-[15px] text-gray-800 dark:text-gray-100"><ChuMarkdown chu={ra} /></div>
          : <div className="space-y-3">
              <p className="text-sm text-gray-400">{dang ? 'AI đang viết…' : 'Điền bên trái rồi bấm nút — kết quả hiện ở đây. Chỉ tốn token khi bấm.'}</p>
              {mau && !dang && (
                <button type="button" onClick={() => { setRa(mau); setLaMau(true); }}
                  className="text-sm text-[#2f9e44] hover:underline"><i className="ri-eye-line mr-1" />Xem kết quả mẫu (không tốn token)</button>
              )}
            </div>}
        {laMau && <p className="mt-3 text-xs text-gray-400">AI đã viết bản này từ dữ liệu mẫu ở ô bên trái (Deepseek V4 Pro). Bấm nút xanh để AI viết cho sản phẩm của bạn.</p>}
      </div>
    </div>
  );
}
