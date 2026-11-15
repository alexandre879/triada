import { useEffect } from 'react';
import CartDrawer from './components/CartDrawer.jsx';
import Footer from './components/Footer.jsx';
import Header from './components/Header.jsx';
import QuickView from './components/QuickView.jsx';
import { CatalogProvider } from './lib/catalog.jsx';
import { LangProvider, useLang } from './lib/i18n.jsx';
import { RouterProvider, usePath } from './lib/router.jsx';
import { StoreProvider } from './lib/store.jsx';
import Checkout from './pages/Checkout.jsx';
import Home from './pages/Home.jsx';
import NotFound from './pages/NotFound.jsx';
import OrderPage from './pages/Order.jsx';

/* Fade sections in as they scroll into view */
function useReveal(...deps) {
  useEffect(() => {
    const els = document.querySelectorAll('[data-reveal]:not(.in)');
    if (!('IntersectionObserver' in window)) {
      els.forEach(el => el.classList.add('in'));
      return undefined;
    }
    const io = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('in');
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.06 });
    els.forEach(el => io.observe(el));
    return () => io.disconnect();
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
}

function route(path) {
  if (path === '/' || path === '/index.html') return <Home />;
  if (/^\/checkout\/?$/.test(path)) return <Checkout />;
  const order = path.match(/^\/order(?:\/([\w-]+))?\/?$/);
  if (order) return <OrderPage key={order[1] || ''} number={order[1] ? order[1].toUpperCase() : ''} />;
  return <NotFound />;
}

function Storefront() {
  const { lang, t } = useLang();
  const path = usePath();
  useReveal(lang, path);
  useEffect(() => {
    const page = path === '/' ? null : path.startsWith('/checkout') ? 'co_title' : path.startsWith('/order') ? 'track_title' : 'not_found';
    document.title = page ? `${t(page)} — ტრიადა` : 'ტრიადა • Triad — ქართული ტყავის ნაწარმი';
  }, [path, t]);

  return (
    <>
      <Header />
      <main id="top">{route(path)}</main>
      <Footer />
      <CartDrawer />
      <QuickView />
    </>
  );
}

export default function App() {
  return (
    <RouterProvider>
      <LangProvider>
        <CatalogProvider>
          <StoreProvider>
            <Storefront />
          </StoreProvider>
        </CatalogProvider>
      </LangProvider>
    </RouterProvider>
  );
}
