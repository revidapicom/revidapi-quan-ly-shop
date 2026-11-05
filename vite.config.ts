/**
 * Bản "Bộ công cụ bán hàng" chạy trên máy khách (localhost), dùng lại đúng các trang Ứng dụng AI.
 * Đổi 2 chỗ: đăng nhập web → API key (supabase-local), khung dashboard → KhungLocal.
 * Build: npm run build → dist/
 */
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react-swc';
import AutoImport from 'unplugin-auto-import/vite';
import { resolve } from 'node:path';

const thay: Record<string, string> = {
  'lib/supabase': resolve(__dirname, 'src/local/supabase-local.ts'),
  'ung-dung/KhungUngDung': resolve(__dirname, 'src/local/KhungLocal.tsx'),
};

export default defineConfig({
  base: './',
  publicDir: false,
  plugins: [
    { name: 'ban-local', enforce: 'pre', resolveId(id) {
      for (const [duoi, dich] of Object.entries(thay)) if (id.replace(/\.(ts|tsx)$/, '').endsWith(duoi) || id.endsWith('/' + duoi.split('/')[1])) return dich;
      return null;
    } },
    react(),
    AutoImport({ imports: [{ react: ['React', 'useState', 'useEffect', 'useMemo', 'useRef', 'useCallback'] }], dts: false }),
  ],
  define: { 'import.meta.env.VITE_IMAGE_API_BASE': JSON.stringify('https://revidapi.com/v1'), 'import.meta.env.VITE_VIDEO_API_BASE': JSON.stringify('https://revidapi.com/v1') },
  resolve: { alias: { '@': resolve(__dirname, './src') } },
  build: { outDir: 'dist', emptyOutDir: true  },
});
