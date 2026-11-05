import type { Config } from 'tailwindcss';

export default {
  // 'class': giao diện đổi theo class `dark` trên <html>, do người dùng bấm.
  // Không dùng 'media' vì khách cần TỰ chọn, không phụ thuộc cài đặt máy —
  // nhưng lần đầu vào thì vẫn lấy cài đặt máy làm mặc định (xem useTheme).
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // Đồng nhất màu chủ đạo với logo RevidAPI (xanh lá).
        // Remap teal/cyan → bảng xanh thương hiệu để mọi class teal-*/cyan-* thành xanh.
        teal: {
          50: '#f0fdf4',
          100: '#dcfce7',
          200: '#bbf7d0',
          300: '#86efac',
          400: '#34d399',
          500: '#15803d',
          600: '#166534',
          700: '#14532d',
          800: '#14532d',
          900: '#052e16',
          950: '#022c13',
        },
        cyan: {
          50: '#ecfdf5',
          100: '#d1fae5',
          200: '#a7f3d0',
          300: '#6ee7b7',
          400: '#34d399',
          500: '#10b981',
          600: '#059669',
          700: '#047857',
          800: '#065f46',
          900: '#064e3b',
          950: '#022c22',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      animation: {
        'fade-in': 'fadeIn 0.3s ease-out',
        marquee: 'marquee 42s linear infinite',
        'marquee-reverse': 'marquee-reverse 48s linear infinite',
        shimmer: 'shimmer 2.2s ease-in-out infinite',
        'pulse-bar': 'pulseBar 8s ease-in-out infinite',
        'typing-caret': 'typingCaret 0.9s step-end infinite',
        'bento-float': 'bentoFloat 6s ease-in-out infinite',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0', transform: 'translateY(-10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        marquee: {
          from: { transform: 'translateX(0)' },
          to: { transform: 'translateX(calc(-100% - 1.5rem))' },
        },
        'marquee-reverse': {
          from: { transform: 'translateX(calc(-100% - 1.5rem))' },
          to: { transform: 'translateX(0)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        pulseBar: {
          '0%': { width: '8%' },
          '70%': { width: '92%' },
          '100%': { width: '8%' },
        },
        typingCaret: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0' },
        },
        bentoFloat: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-6px)' },
        },
      },
    },
  },
  plugins: [],
} satisfies Config;
