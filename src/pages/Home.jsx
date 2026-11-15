import Hero from '../components/Hero.jsx';
import { Corporate, Faq, Pillars, PersonalizeTeaser, PromoBand, Story, TikTokSection, Ticker } from '../components/Sections.jsx';
import Shop, { Categories } from '../components/Shop.jsx';

export default function Home() {
  return (
    <>
      <Hero />
      <Ticker />
      <Categories />
      <Shop />
      <PromoBand />
      <PersonalizeTeaser />
      <Pillars />
      <Corporate />
      <TikTokSection />
      <Story />
      <Faq />
    </>
  );
}
