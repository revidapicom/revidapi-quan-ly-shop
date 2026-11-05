/**
 * Bản chạy trên máy khách không có đăng nhập web: "phiên" chính là API key khách dán vào,
 * gửi thẳng tới https://revidapi.com/v1 dưới dạng Bearer — y như mọi app khác dùng key.
 */
export const KHOA_KEY = 'revidapi-key';
export const docKey = () => { try { return localStorage.getItem(KHOA_KEY) || ''; } catch { return ''; } };
export const supabase = {
  auth: {
    getSession: async () => {
      if (!docKey()) throw new Error('Chưa có API key — bấm nút "API key" ở góc trên, dán key RevidAPI rồi bấm lại.');
      return { data: { session: { access_token: docKey() } } };
    },
  },
};
export default supabase;
