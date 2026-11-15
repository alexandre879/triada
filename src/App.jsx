import { useEffect } from 'react';
import CartDrawer from './components/CartDrawer.jsx';
import Footer from './components/Footer.jsx';
import Header from './components/Header.jsx';
import WhatsAppButton from './components/WhatsAppButton.jsx';
import { CatalogProvider } from './lib/catalog.jsx';
import { LangProvider, useLang } from './lib/i18n.jsx';
import { RouterProvider, useRoute } from './lib/router.jsx';
import { StoreProvider } from './lib/store.jsx';
import About from './pages/About.jsx';
import Checkout from './pages/Checkout.jsx';
import CorporatePage from './pages/Corporate.jsx';
import Help from './pages/Help.jsx';
import Home from './pages/Home.jsx';
import Legal from './pages/Legal.jsx';
import NotFound from './pages/NotFound.jsx';
import OrderPage from './pages/Order.jsx';
import ProductPage from './pages/ProductPage.jsx';
import ShopPage from './pages/ShopPage.jsx';
import Studio from './pages/Studio.jsx';
import Wishlist from './pages/Wishlist.jsx';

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

const ROUTES = [
  [/^\/$/, () => <Home />],
  [/^\/shop(?:\/([\w-]+))?$/, m => <ShopPage key={m[1] || 'all'} cat={m[1]} />],
  [/^\/product\/([\w-]+)$/, m => <ProductPage id={m[1]} />],
  [/^\/personalize$/, () => <Studio />],
  [/^\/corporate$/, () => <CorporatePage />],
  [/^\/about$/, () => <About />],
  [/^\/help$/, () => <Help />],
  [/^\/terms$/, () => <Legal key="terms" doc="terms" />],
  [/^\/privacy$/, () => <Legal key="privacy" doc="privacy" />],
  [/^\/wishlist$/, () => <Wishlist />],
  [/^\/checkout$/, () => <Checkout />],
  [/^\/order(?:\/([\w-]+))?$/, m => <OrderPage key={m[1] || ''} number={m[1] ? m[1].toUpperCase() : ''} />]
];

function route(path) {
  for (const [pattern, render] of ROUTES) {
    const m = path.match(pattern);
    if (m) return render(m);
  }
  return <NotFound />;
}

function Storefront() {
  const { lang } = useLang();
  const { path } = useRoute();
  useReveal(lang, path);

  return (
    <>
      <Header />
      <main id="main" tabIndex={-1}>{route(path)}</main>
      <Footer />
      <CartDrawer />
      <WhatsAppButton />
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
