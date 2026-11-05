import { useEffect, useState } from 'react';
import ChuMarkdown from '../components/ChuMarkdown';
import { listChatModels, type ChatModel } from '../../../lib/chat-api';
import { hoiAI } from '../../../lib/ung-dung';
import { o, nut, nutVien } from './erp-ui';

/** Chọn model chat của RevidAPI (bỏ model free/ảnh/giọng như CRM) và một hàm hỏi dùng chung cho các module vận hành. */
export function useAI(macDinh = 'deepseek-v4-pro') {
  const [models, setModels] = useState<ChatModel[]>([]);
  const [model, setModel] = useState('');
  const [ra, setRa] = useState('');
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState('');
  useEffect(() => {
    void listChatModels().then((c) => {
      const ds = c.data.filter((m) => !m.free && !/review|embed|tts|image/i.test(m.id));
      setModels(ds); setModel(ds.find((m) => m.id === macDinh)?.id || ds[0]?.id || '');
    }).catch(() => setLoi('Chưa tải được danh sách model — kiểm tra API key.'));
  }, [macDinh]);
  async function hoi(heThong: string, noiDung: string): Promise<string> {
    if (!model || dang) return '';
    setDang(true); setRa(''); setLoi('');
    try { return await hoiAI(model, [{ role: 'system', content: heThong + ' Trả lời tiếng Việt.' }, { role: 'user', content: noiDung }], undefined, setRa); }
    catch (e) { setLoi(e instanceof Error ? e.message : 'Lỗi gọi AI'); return ''; }
    finally { setDang(false); }
  }
  return { models, model, setModel, ra, setRa, dang, loi, hoi };
}

export function ChonModelAI({ ai }: { ai: ReturnType<typeof useAI> }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select aria-label="Model AI" className={o + ' max-w-[16rem]'} value={ai.model} onChange={(e) => ai.setModel(e.target.value)}>
        {ai.models.map((m) => <option key={m.id} value={m.id}>{m.id}</option>)}
      </select>
      <span className="text-xs text-gray-500">AI chạy qua API RevidAPI bằng key của bạn · trừ credit theo model</span>
    </div>
  );
}

/** Ô hỏi AI có gợi ý sẵn; `ngCanh` là số liệu thật của module ghép vào câu hỏi. */
export function HopAI({ ai, heThong, ngCanh, goiY, them }: {
  ai: ReturnType<typeof useAI>; heThong: string; ngCanh: () => string; goiY: string[]; them?: React.ReactNode;
}) {
  const [cau, setCau] = useState('');
  const chay = (c: string) => { if (c.trim()) void ai.hoi(heThong, `${ngCanh()}\n\nYêu cầu: ${c}`); };
  return (
    <div className="grid gap-3">
      <ChonModelAI ai={ai} />
      <div className="flex flex-wrap gap-2">
        {goiY.map((g) => <button key={g} className={nutVien} disabled={ai.dang} onClick={() => { setCau(g); chay(g); }}>{g}</button>)}
      </div>
      <textarea className={o} rows={3} placeholder="Hỏi trợ lý…" value={cau} onChange={(e) => setCau(e.target.value)} />
      <div className="flex gap-2 flex-wrap"><button className={nut} disabled={ai.dang || !ai.model} onClick={() => chay(cau)}>{ai.dang ? 'Đang viết…' : 'Hỏi AI'}</button>{them}</div>
      {ai.loi && <p className="text-sm text-rose-600">{ai.loi}</p>}
      {ai.ra && <div className="rounded-xl bg-gray-50 dark:bg-gray-800 p-3 text-sm text-gray-800 dark:text-gray-100"><ChuMarkdown chu={ai.ra} /></div>}
    </div>
  );
}
