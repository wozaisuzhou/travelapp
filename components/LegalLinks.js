const NAMES = {
  en: ['Privacy', 'Terms'],
  zh: ['隐私政策', '使用条款'],
  ja: ['プライバシー', '利用規約'],
  fr: ['Confidentialité', 'Conditions'],
};

export default function LegalLinks({ lang }) {
  const [privacy, terms] = NAMES[lang] ?? NAMES.en;
  return (
    <p className="legal-links">
      <a href="/privacy" target="_blank">{privacy}</a> · <a href="/terms" target="_blank">{terms}</a>
    </p>
  );
}
