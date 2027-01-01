// 隐私政策和使用条款共用的版式。内容只有英文，改了数据用法要同步改这两页
import { BRAND, CONTACT_EMAIL } from '../lib/about';

export default function LegalPage({ title, children }) {
  return (
    <div className="legal-page">
      <article>
        <p><a href="/">← {BRAND.name}</a></p>
        <h1>{title}</h1>
        <p className="updated">Last updated: December 31, 2026</p>
        {children}
        {CONTACT_EMAIL && (
          <>
            <h2>Contact</h2>
            <p>Questions or requests: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>
          </>
        )}
      </article>
    </div>
  );
}
