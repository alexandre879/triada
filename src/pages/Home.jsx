import Hero from '../components/Hero.jsx';
import { CorporateBand, Faq, Pillars, PersonalizeTeaser, PromoBand, Story, TikTokSection, Ticker, TrustBar } from '../components/Sections.jsx';
import Featured, { Categories } from '../components/Shop.jsx';
import { usePageMeta } from '../lib/seo.js';

export default function Home() {
  usePageMeta('');
  return (
    <>
      <Hero />
      <TrustBar />
      <Ticker />
      <Categories />
      <Featured />
      <PromoBand />
      <PersonalizeTeaser />
      <Pillars />
      <CorporateBand />
      <TikTokSection />
      <Story />
      <Faq limit={3} more />
    </>
  );
}
