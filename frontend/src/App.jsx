import DieuHuongChinh from './DieuHuong/DieuHuongChinh';
import { useLocation } from 'react-router-dom';
import { ThemeProvider, ThemeToggle } from './Layouts/ThemeControl.jsx';
import { HopThoaiHost } from './utils/hopThoai.jsx';

const publicLayoutRoutes = new Set([
  '/',
  '/dich-vu',
  '/bang-gia',
  '/tin-tuc',
  '/tuyen-dung',
  '/uoc-tinh-cuoc',
  '/tim-buu-cuc'
]);

function App() {
  const { pathname } = useLocation();
  const hasPublicHeader = publicLayoutRoutes.has(pathname) || pathname.startsWith('/tin-tuc/');

  return (
    <ThemeProvider>
      <DieuHuongChinh />
      <HopThoaiHost />
      {!hasPublicHeader && (
        <ThemeToggle className="fixed bottom-[calc(1.5rem+env(safe-area-inset-bottom))] right-36 z-40" />
      )}
    </ThemeProvider>
  );
}

export default App;