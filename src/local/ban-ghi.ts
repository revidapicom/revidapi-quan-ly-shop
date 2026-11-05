import { docHet, ghi, xoa, type TaiLieu } from '../lib/van-hanh-db';

/**
 * Bản nháp chăm sóc khách và lịch đăng bài nằm trong kho Tài liệu (thư mục riêng) để tự đồng bộ
 * lên máy chủ Kênh Chat — máy chủ đọc đúng thư mục đó để đăng bài đã duyệt lên Fanpage.
 */
export type BanGhi<T> = T & { id: string; ten: string };

export async function docThuMuc<T>(thuMuc: string): Promise<BanGhi<T>[]> {
  const ds = (await docHet<TaiLieu>('taiLieu')).filter((t) => t.thuMuc === thuMuc);
  return ds.flatMap((t) => { try { return [{ ...(JSON.parse(t.noiDung) as T), id: t.id, ten: t.ten }]; } catch { return []; } });
}

export const luuBanGhi = <T extends object>(thuMuc: string, b: BanGhi<T>) => {
  const { id, ten, ...v } = b;
  return ghi<TaiLieu>('taiLieu', { id, thuMuc, ten, noiDung: JSON.stringify(v), sua: Date.now() });
};
export const xoaBanGhi = (id: string) => xoa('taiLieu', id);
