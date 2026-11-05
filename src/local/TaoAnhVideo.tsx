import { useEffect, useState } from 'react';
import KhungLocal from './KhungLocal';
import { lop, the } from '../pages/dashboard/ung-dung/CongCuAI';
import { generate, listModels, type StudioModel } from '../lib/image-studio-api';
import { generateVideo, giaThapNhat, listVideoModels, type VideoModel } from '../lib/video-studio-api';
import { docKey } from './supabase-local';

/** Tạo ảnh / video gọn cho máy khách: gọi thẳng /v1 bằng API key đã dán, không cần đăng nhập web. */
type Ket = { loai: 'anh' | 'video'; url: string; prompt: string; credit?: number };
const nut = 'px-4 py-2 rounded-lg text-sm font-medium';

export default function TaoAnhVideo() {
  const [loai, setLoai] = useState<'anh' | 'video'>('anh');
  const [anh, setAnh] = useState<StudioModel[]>([]), [video, setVideo] = useState<VideoModel[]>([]);
  const [model, setModel] = useState(''), [prompt, setPrompt] = useState(''), [khung, setKhung] = useState('1:1');
  const [dang, setDang] = useState(''), [loi, setLoi] = useState(''), [ket, setKet] = useState<Ket[]>([]);
  useEffect(() => {
    listModels().then(setAnh).catch((e) => setLoi(e.message));
    const k = docKey(); if (k) listVideoModels(k).then(setVideo).catch(() => {});
  }, []);
  const ds = loai === 'anh' ? anh.map((m) => ({ id: m.id, ten: `${m.label} · ${m.credits} credit` }))
    : video.map((m) => ({ id: m.id, ten: `${m.ten} · từ ${giaThapNhat(m) ?? '?'} credit` }));
  useEffect(() => { setModel(ds[0]?.id || ''); setKhung(loai === 'anh' ? '1:1' : '9:16'); }, [loai, anh.length, video.length]); // eslint-disable-line react-hooks/exhaustive-deps

  async function tao() {
    if (!prompt.trim() || !model) return;
    setLoi(''); setDang(loai === 'anh' ? 'Đang tạo ảnh…' : 'Đang tạo video (1-5 phút)…');
    try {
      if (loai === 'anh') {
        const r = await generate({ model, prompt, aspectRatio: khung });
        setKet([{ loai, url: r.url || `data:image/png;base64,${r.b64}`, prompt, credit: r.creditsCharged }, ...ket]);
      } else {
        const mo = video.find((v) => v.id === model);
        const r = await generateVideo({ apiKey: docKey(), model, prompt, aspectRatio: khung, duration: mo?.durations?.[0], resolution: mo?.resolutions?.[0],
          audio: mo?.audio ? false : undefined, onProgress: (p) => setDang(`Đang tạo video… ${p || 0}%`) });
        setKet([{ loai, url: r.url, prompt, credit: r.creditsCharged }, ...ket]);
      }
    } catch (e) { setLoi((e as Error).message); }
    setDang('');
  }

  return (
    <KhungLocal duong="/tao-anh-video" tieuDe="Tạo ảnh & video" icon="ri-image-2-line"
      mo="Ảnh bài đăng, ảnh sản phẩm, video ngắn 9:16 — trừ credit theo model, giá ghi ngay cạnh tên.">
      <div className={`${the} p-4 mb-4 space-y-3`}>
        <div className="flex gap-2">
          {(['anh', 'video'] as const).map((l) => (
            <button key={l} type="button" onClick={() => setLoai(l)}
              className={`${nut} border ${loai === l ? 'bg-rose-600 text-white border-rose-600' : 'border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200'}`}>
              {l === 'anh' ? 'Ảnh' : 'Video'}
            </button>
          ))}
        </div>
        <textarea className={`${lop} min-h-[90px]`} value={prompt} onChange={(e) => setPrompt(e.target.value)}
          placeholder={loai === 'anh' ? 'VD: a pastel strawberry birthday cake on a wooden table, soft daylight, bakery photo' : 'VD: slow close-up of cream being piped onto a cake, warm kitchen light'} />
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs text-gray-500">Model
            <select className={`${lop} mt-1 !w-auto max-w-full`} value={model} onChange={(e) => setModel(e.target.value)}>
              {ds.map((m) => <option key={m.id} value={m.id}>{m.ten}</option>)}
            </select>
          </label>
          <label className="text-xs text-gray-500">Khung
            <select className={`${lop} mt-1 !w-auto max-w-full`} value={khung} onChange={(e) => setKhung(e.target.value)}>
              {['1:1', '4:5', '9:16', '16:9'].map((k) => <option key={k}>{k}</option>)}
            </select>
          </label>
          <button type="button" disabled={!!dang || !prompt.trim() || !model} onClick={tao} className={`${nut} bg-rose-600 text-white disabled:opacity-50`}>
            {loai === 'anh' ? 'Tạo ảnh' : 'Tạo video'}
          </button>
          {dang && <span className="text-sm text-gray-500">{dang}</span>}
          {loi && <span className="text-sm text-red-600">{loi}</span>}
        </div>
        {!docKey() && <p className="text-sm text-amber-600">Chưa có API key — bấm nút key ở góc trên để dán.</p>}
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {ket.map((k, i) => (
          <figure key={i} className={`${the} p-2`}>
            {k.loai === 'anh' ? <img src={k.url} alt={k.prompt} className="rounded-lg w-full" /> : <video src={k.url} controls className="rounded-lg w-full" />}
            <figcaption className="text-xs text-gray-500 mt-1 flex gap-2">
              <span className="truncate flex-1">{k.prompt}</span>{k.credit != null && <span>{k.credit} credit</span>}
              <a href={k.url} target="_blank" rel="noreferrer" className="text-rose-600">Mở</a>
            </figcaption>
          </figure>
        ))}
      </div>
    </KhungLocal>
  );
}
