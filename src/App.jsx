import { Component, lazy, Suspense, useEffect } from 'react';
import AppBanner from './components/AppBanner.jsx';
import Assistant from './components/Assistant.jsx';
import CartDrawer from './components/CartDrawer.jsx';
import Footer from './components/Footer.jsx';
import Header from './components/Header.jsx';
import Icon from './components/Icon.jsx';
import { AccountProvider, WishlistSync } from './lib/account.jsx';
import { CatalogProvider } from './lib/catalog.jsx';
import { LangProvider, useLang } from './lib/i18n.jsx';
import { RouterProvider, useRoute } from './lib/router.jsx';
import { StoreProvider } from './lib/store.jsx';
import Home from './pages/Home.jsx';

// After a deploy, an open tab may ask for a page bundle that no longer exists on the server.
// Reload once to pick up the new version; if it still fails (e.g. offline), the error boundary below shows a retry.
const RELOAD_KEY = 'triada_chunk_reload';
const lazyPage = load => lazy(() => load().then(
  mod => { try { sessionStorage.removeItem(RELOAD_KEY); } catch { /* storage unavailable */ } return mod; },
  err => {
    let reloaded = true;
    try { reloaded = !!sessionStorage.getItem(RELOAD_KEY); sessionStorage.setItem(RELOAD_KEY, '1'); } catch { /* storage unavailable */ }
    if (reloaded || !navigator.onLine) throw err;
    location.reload();
    return new Promise(() => {}); // keep the loading state until the reload happens
  }
));

// The home page ships in the main bundle; every other page is its own chunk, fetched on first visit.
const pages = {
  shop: () => import('./pages/ShopPage.jsx'),
  product: () => import('./pages/ProductPage.jsx')
};
// start downloading the page someone landed on right away, in parallel with React starting up
if (/^\/product\//.test(location.pathname)) pages.product();
else if (/^\/shop(\/|$)/.test(location.pathname)) pages.shop();

const ShopPage = lazyPage(pages.shop);
const ProductPage = lazyPage(pages.product);
const Studio = lazyPage(() => import('./pages/Studio.jsx'));
const About = lazyPage(() => import('./pages/About.jsx'));
const Help = lazyPage(() => import('./pages/Help.jsx'));
const Legal = lazyPage(() => import('./pages/Legal.jsx'));
const Wishlist = lazyPage(() => import('./pages/Wishlist.jsx'));
const Checkout = lazyPage(() => import('./pages/Checkout.jsx'));
const OrderPage = lazyPage(() => import('./pages/Order.jsx'));
const AppPage = lazyPage(() => import('./pages/AppPage.jsx'));
const Account = lazyPage(() => import('./pages/Account.jsx'));
const Design = lazyPage(() => import('./pages/Design.jsx'));
const DesignStatus = lazyPage(() => import('./pages/DesignStatus.jsx'));
const NotFound = lazyPage(() => import('./pages/NotFound.jsx'));

function LoadError() {
  const { t } = useLang();
  return (
    <section className="wrap">
      <div className="empty-state" style={{ minHeight: '60vh' }}>
        <h3>{t('load_error')}</h3>
        <p>{t('load_error_text')}</p>
        <div className="btn-row"><button className="btn btn-primary" onClick={() => location.reload()}><Icon name="ret" /> {t('retry')}</button></div>
      </div>
    </section>
  );
}

/** Catches a page that failed to load or render, so the header, cart and footer keep working. */
class PageBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidUpdate(prev) { if (prev.path !== this.props.path && this.state.failed) this.setState({ failed: false }); }
  render() { return this.state.failed ? <LoadError /> : this.props.children; }
}

/* Fade sections in as they scroll into view — including sections of pages that load later */
function useReveal() {
  useEffect(() => {
    const io = 'IntersectionObserver' in window && new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('in');
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.06 });
    let frame = 0;
    const scan = () => {
      frame = 0;
      document.querySelectorAll('[data-reveal]:not(.in)').forEach(el => (io ? io.observe(el) : el.classList.add('in')));
    };
    scan();
    const mo = new MutationObserver(() => { frame ||= requestAnimationFrame(scan); });
    mo.observe(document.getElementById('root'), { childList: true, subtree: true });
    return () => { mo.disconnect(); if (io) io.disconnect(); cancelAnimationFrame(frame); };
  }, []);
}

/* Warm up the two pages almost every visitor opens next, once the browser is idle */
function usePrefetch() {
  useEffect(() => {
    const idle = window.requestIdleCallback || (fn => setTimeout(fn, 1500));
    const id = idle(() => { pages.shop(); pages.product(); });
    return () => (window.cancelIdleCallback || clearTimeout)(id);
  }, []);
}

const ROUTES = [
  [/^\/$/, () => <Home />],
  [/^\/shop(?:\/([\w-]+))?$/, m => <ShopPage key={m[1] || 'all'} cat={m[1]} />],
  [/^\/product\/([\w-]+)$/, m => <ProductPage id={m[1]} />],
  [/^\/personalize$/, () => <Studio />],
  [/^\/design$/, () => <Design />],
  [/^\/design\/([\w-]+)$/, m => <DesignStatus key={m[1]} number={m[1].toUpperCase()} />],
  [/^\/about$/, () => <About />],
  [/^\/help$/, () => <Help />],
  [/^\/terms$/, () => <Legal key="terms" doc="terms" />],
  [/^\/privacy$/, () => <Legal key="privacy" doc="privacy" />],
  [/^\/wishlist$/, () => <Wishlist />],
  [/^\/app$/, () => <AppPage />],
  [/^\/account$/, () => <Account />],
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
  const { path } = useRoute();
  useReveal();
  usePrefetch();

  return (
    <>
      <Header />
      <main id="main" tabIndex={-1}>
        <PageBoundary path={path}>
          <Suspense fallback={<div className="page-loading" aria-busy="true" />}>{route(path)}</Suspense>
        </PageBoundary>
      </main>
      <Footer minimal={path.startsWith('/checkout')} />
      <CartDrawer />
      <Assistant />
      <AppBanner />
      <WishlistSync />
    </>
  );
}

export default function App() {
  return (
    <RouterProvider>
      <LangProvider>
        <CatalogProvider>
          <StoreProvider>
            <AccountProvider>
              <Storefront />
            </AccountProvider>
          </StoreProvider>
        </CatalogProvider>
      </LangProvider>
    </RouterProvider>
  );
}
