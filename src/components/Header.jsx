import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORIES, COLORS, CONFIG } from '../data.js';
import { useCatalog } from '../lib/catalog.jsx';
import { matchesQuery, searchIndex } from '../lib/search.js';
import { NavLink, navigate, useRoute } from '../lib/router.jsx';
import { useLang } from '../lib/i18n.jsx';
import { money, useStore } from '../lib/store.jsx';
import Icon from './Icon.jsx';
import LangSwitch from './LangSwitch.jsx';
import { Logo } from './ProductArt.jsx';
import ProductVisual from './ProductVisual.jsx';
import { useAccount } from '../lib/account.jsx';

const NAV = [
  ['/shop', 'nav_shop'],
  ['/personalize', 'nav_personalize'],
  ['/design', 'nav_design'],
  ['/about', 'nav_about']
];

function Announcement() {
  const { t } = useLang();
  const items = t('announce');
  return (
    <div className="announce" role="region" aria-label="Announcements">
      <div className="announce-track">
        {[...items, ...items].map((a, i) => (
          <Fragment key={i}><span>{a}</span><i>✦</i></Fragment>
        ))}
      </div>
    </div>
  );
}

function SearchPanel({ onClose }) {
  const { t, L } = useLang();
  const { products } = useCatalog();
  const [q, setQ] = useState('');
  const input = useRef(null);
  useEffect(() => { input.current?.focus(); }, []);

  const results = useMemo(() => {
    if (!q.trim()) return [];
    return products.filter(p => {
      const cat = CATEGORIES.find(c => c.id === p.cat);
      return matchesQuery(searchIndex([p.code, p.name.ka, p.name.en, cat?.ka, cat?.en, ...p.colors.flatMap(c => [COLORS[c].ka, COLORS[c].en])]), q);
    }).slice(0, 6);
  }, [q, products]);

  return (
    <div className="search-panel">
      <div className="wrap">
        <form className="search-form" role="search" onSubmit={e => { e.preventDefault(); if (q.trim()) { navigate(`/shop?q=${encodeURIComponent(q.trim())}`); onClose(); } }}>
          <Icon name="search" />
          <input ref={input} type="search" value={q} onChange={e => setQ(e.target.value)} placeholder={t('search_ph')} aria-label={t('search')} autoComplete="off" />
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('close')}><Icon name="close" /></button>
        </form>
        <div className="search-results">
          {q.trim() && !results.length && <p className="sr-none">{t('search_none')}</p>}
          {results.map(p => (
            <a key={p.id} className="sr-item" href={`/product/${p.id}`} onClick={onClose}>
              <ProductVisual className="sr-art" p={p} color={p.colors[0]} />
              <span>
                <span className="sr-name">{L(p.name)}</span><br />
                <span className="sr-cat">{L(CATEGORIES.find(c => c.id === p.cat))}</span>
              </span>
              <span className="sr-price">{money(p.price)}</span>
            </a>
          ))}
          {results.length > 0 && <a className="sr-all" href={`/shop?q=${encodeURIComponent(q.trim())}`} onClick={onClose}>{t('search_all')} →</a>}
        </div>
      </div>
    </div>
  );
}

function MenuDrawer({ open, onClose }) {
  const { t, L } = useLang();
  // while the menu is open the page behind stays still (only the menu scrolls); Esc closes it
  useEffect(() => {
    if (!open) return;
    document.body.classList.add('no-scroll');
    const onKey = e => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.classList.remove('no-scroll');
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);
  return (
    <>
      {open && <div className="scrim" onClick={onClose} />}
      <aside className={`drawer drawer-left ${open ? 'is-open' : ''}`} aria-hidden={!open} aria-label={t('menu')}>
        <div className="drawer-head">
          <a className="brand" href="/" onClick={onClose}><Logo size={34} /><span className="brand-text"><b>ტრიადა</b><small>TRIAD</small></span></a>
          <button className="icon-btn" onClick={onClose} aria-label={t('close')}><Icon name="close" /></button>
        </div>
        <nav className="menu-nav">
          {[...NAV, ['/wishlist', 'wishlist'], ['/account', 'acc_title'], ['/help', 'nav_help'], ['/order', 'acc_orders'], ['/app', 'nav_app']].map(([href, key]) => (
            <NavLink key={key} to={href} onClick={onClose}>{t(key)}<Icon name="arrow" /></NavLink>
          ))}
        </nav>
        <div className="menu-section">
          <h2 className="f-title">{t('cats_title')}</h2>
          <div className="menu-cats">
            {CATEGORIES.map(c => <a key={c.id} className="chip" href={`/shop/${c.id}`} onClick={onClose}>{L(c)}</a>)}
          </div>
        </div>
        <div className="menu-foot">
          <div className="menu-socials">
            {CONFIG.whatsapp && <a className="btn btn-wa menu-social" href={`https://wa.me/${CONFIG.whatsapp}`} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp"><Icon name="whatsapp" /></a>}
            <a className="btn btn-tt menu-social" href={CONFIG.tiktok} target="_blank" rel="noopener noreferrer" aria-label={`TikTok ${CONFIG.tiktokHandle}`}><Icon name="tiktok" /></a>
            <a className="btn btn-fb menu-social" href={CONFIG.facebook} target="_blank" rel="noopener noreferrer" aria-label="Facebook"><Icon name="facebook" /></a>
            <a className="btn btn-ig menu-social" href={CONFIG.instagram} target="_blank" rel="noopener noreferrer" aria-label={`Instagram ${CONFIG.instagramHandle}`}><Icon name="instagram" /></a>
          </div>
          <LangSwitch />
        </div>
      </aside>
    </>
  );
}

/** Signed in → link to /account; signed out → opens the phone sign-in. */
function AccountButton() {
  const { t } = useLang();
  const { customer, signIn } = useAccount();
  if (customer) {
    return <a className="icon-btn is-signed-in" href="/account" aria-label={t('acc_title')}><Icon name="user" /><span className="acc-dot" aria-hidden="true" /></a>;
  }
  return <button className="icon-btn" onClick={() => signIn()} aria-label={t('sign_in')}><Icon name="user" /></button>;
}

export default function Header() {
  const { t } = useLang();
  const { path } = useRoute();
  const { count, wish, setCartOpen } = useStore();
  const [scrolled, setScrolled] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <>
      {!path.startsWith('/checkout') && <Announcement />}
      <header className={`site-header ${scrolled ? 'is-scrolled' : ''}`}>
        <div className="wrap header-inner">
          <div className="header-left">
            <button className="icon-btn hide-desktop menu-toggle" onClick={() => setMenuOpen(true)} aria-label={t('menu')}><Icon name="menu" /></button>
            <nav className="main-nav hide-mobile" aria-label="Main">
              {NAV.map(([href, key]) => <NavLink key={key} to={href}>{t(key)}</NavLink>)}
            </nav>
          </div>
          <a className="brand" href="/" aria-label="ტრიადა • Triad">
            <Logo size={34} />
            <span className="brand-text"><b>ტრიადა</b><small>TRIAD · GEORGIA</small></span>
          </a>
          <div className="header-actions">
            <button className="icon-btn" onClick={() => setSearchOpen(v => !v)} aria-label={t('search')} aria-expanded={searchOpen}><Icon name="search" /></button>
            <LangSwitch className="hide-mobile" />
            <a className="icon-btn hide-mobile" href="/wishlist" aria-label={t('wishlist')}><Icon name="heart" /><span className="count">{wish.length || ''}</span></a>
            <AccountButton />
            <button className="icon-btn" onClick={() => setCartOpen(true)} aria-label={t('cart')}>
              <Icon name="bag" />
              <span key={count} className={`count ${count ? 'bump' : ''}`}>{count || ''}</span>
            </button>
          </div>
        </div>
        {searchOpen && <SearchPanel onClose={() => setSearchOpen(false)} />}
      </header>
      <MenuDrawer open={menuOpen} onClose={() => setMenuOpen(false)} />
    </>
  );
}
