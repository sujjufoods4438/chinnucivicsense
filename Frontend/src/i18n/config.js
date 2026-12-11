import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import enTranslations from './en.json';
import hiTranslations from './hi.json';
import teTranslations from './te.json';
import { CS2_RESOURCES } from './cs2Translations';

const resources = {
  en: { translation: { ...enTranslations, ...CS2_RESOURCES.en } },
  te: { translation: { ...enTranslations, ...teTranslations, ...CS2_RESOURCES.te } },
  hi: { translation: { ...enTranslations, ...hiTranslations, ...CS2_RESOURCES.hi } },
  ta: { translation: { ...enTranslations, ...CS2_RESOURCES.ta } },
  kn: { translation: { ...enTranslations, ...CS2_RESOURCES.kn } },
  mr: { translation: { ...enTranslations, ...CS2_RESOURCES.mr } },
  es: { translation: { ...enTranslations, ...CS2_RESOURCES.es } },
};

i18n.use(initReactI18next).init({
  resources,
  lng: localStorage.getItem('preferredLanguage') || 'en',
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false,
  },
});

export default i18n;
