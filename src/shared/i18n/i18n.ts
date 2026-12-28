import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type SammiLang = 'ru' | 'kz' | 'en';

const DICT: Record<SammiLang, Record<string, string>> = {
  ru: {
    welcome: 'Добро пожаловать в SAMMI',
    slogan: 'Ты придумываешь — SAMMI воплощает.',
    concept: 'DESIGN → PERSONALIZE → BUY',
    hero_desc:
      'Fashion-tech платформа: покупайте готовые вещи у брендов без регистрации или создавайте собственный дизайн с AI, настраивайте детали и заказывайте пошив в ателье.',
    menu_home: 'Главная страница',
    menu_create: 'CREATE — Создать одежду',
    menu_buy: 'BUY — Готовая одежда',
    menu_account: 'Личный кабинет',
    menu_support: 'Поддержка',
    menu_admin: 'Управление SAMMI (OWNER)',
    menu_brand: 'Кабинет магазина / бренда',
    create_title: 'CREATE',
    create_desc: 'Создать собственную одежду с AI, настроить ткань, детали, персональную модель и заказать пошив в ателье.',
    create_cta: 'Начать создание →',
    buy_title: 'BUY',
    buy_desc: 'Купить готовую одежду в магазинах и у брендов. Без обязательной регистрации.',
    buy_cta: 'Открыть каталог →',
    partner_cta_title: 'Хотите стать партнёром SAMMI?',
    partner_cta_desc: 'Для подключения магазина, бренда или ателье напишите администрации SAMMI:',
    brands_title: 'Магазины и бренды',
    view_catalog: 'Посмотреть каталог',
    categories_title: 'Категории одежды',
    cart_title: 'Корзина',
    checkout_cta: 'Оформить заказ →',
    pickup: 'Самовывоз',
    delivery: 'Доставка',
    saved_products: 'Сохранённые товары',
    saved_designs: 'Сохранённые дизайны',
  },
  kz: {
    welcome: 'SAMMI-ге қош келдіңіз',
    slogan: 'Сіз ойлап табасыз — SAMMI жүзеге асырады.',
    concept: 'DESIGN → PERSONALIZE → BUY',
    hero_desc:
      'Fashion-tech платформа: брендтерден дайын киімді тіркелусіз сатып алыңыз немесе AI көмегімен өз дизайныңызды жасап, ательеде тіктіріңіз.',
    menu_home: 'Басты бет',
    menu_create: 'CREATE — Киім жасау',
    menu_buy: 'BUY — Дайын киім',
    menu_account: 'Жеке кабинет',
    menu_support: 'Қолдау қызметі',
    menu_admin: 'SAMMI басқару (OWNER)',
    menu_brand: 'Дүкен / бренд кабинеті',
    create_title: 'CREATE',
    create_desc: 'AI көмегімен жеке киім жасау, мата мен бөлшектерді таңдау, жеке модель және ательеде тігуге тапсырыс.',
    create_cta: 'Жасауды бастау →',
    buy_title: 'BUY',
    buy_desc: 'Дүкендер мен брендтерден дайын киім сатып алу. Тіркелу міндетті емес.',
    buy_cta: 'Каталогты ашу →',
    partner_cta_title: 'SAMMI серіктесі болғыңыз келе ме?',
    partner_cta_desc: 'Дүкен, бренд немесе ателье қосу үшін әкімшілікке жазыңыз:',
    brands_title: 'Дүкендер мен брендтер',
    view_catalog: 'Каталогты көру',
    categories_title: 'Киім санаттары',
    cart_title: 'Себет',
    checkout_cta: 'Тапсырыс беру →',
    pickup: 'Өзі алып кету',
    delivery: 'Жеткізу',
    saved_products: 'Сақталған тауарлар',
    saved_designs: 'Сақталған дизайндар',
  },
  en: {
    welcome: 'Welcome to SAMMI',
    slogan: 'You imagine — SAMMI brings it to life.',
    concept: 'DESIGN → PERSONALIZE → BUY',
    hero_desc:
      'Fashion-tech ecosystem: shop ready-made clothing from real brands without signing up, or design custom garments with AI and order tailoring from partner ateliers.',
    menu_home: 'Home',
    menu_create: 'CREATE — Design Clothing',
    menu_buy: 'BUY — Ready-Made Shop',
    menu_account: 'My Account',
    menu_support: 'Support',
    menu_admin: 'OWNER Admin Panel',
    menu_brand: 'Brand / Store Studio',
    create_title: 'CREATE',
    create_desc: 'Design custom clothing with AI, customize fabrics & details, preview your personal model, and order tailoring.',
    create_cta: 'Start Creating →',
    buy_title: 'BUY',
    buy_desc: 'Shop ready-made clothing from real stores and brands. No registration required.',
    buy_cta: 'Explore Catalog →',
    partner_cta_title: 'Want to become a SAMMI partner?',
    partner_cta_desc: 'To connect your store, brand, or atelier, contact SAMMI administration:',
    brands_title: 'Stores & Brands',
    view_catalog: 'View Catalog',
    categories_title: 'Clothing Categories',
    cart_title: 'Cart',
    checkout_cta: 'Checkout →',
    pickup: 'Pickup',
    delivery: 'Delivery',
    saved_products: 'Saved Products',
    saved_designs: 'Saved Designs',
  },
};

interface I18nState {
  lang: SammiLang;
  setLang: (lang: SammiLang) => void;
}

export const useI18nStore = create<I18nState>()(
  persist(
    (set) => ({
      lang: 'ru',
      setLang: (lang) => set({ lang }),
    }),
    { name: 'sammi-lang-v1' },
  ),
);

export function useT() {
  const lang = useI18nStore((s) => s.lang);
  return (key: string): string => DICT[lang]?.[key] ?? DICT.ru[key] ?? key;
}
