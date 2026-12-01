import { useTranslations } from 'next-intl';
import { STORAGE_ITEMS } from '../../lib/storage';

// What the site keeps in the browser, one row per item of `STORAGE_ITEMS`: its name, whether it is essential, and what it is for. The
// storage notice and the Privacy page both render this, so the two cannot disagree with each other or with the code.
export function StorageList() {
  const t = useTranslations('storage');
  return (
    <ul className="m-0 flex list-none flex-col gap-3 p-0" data-storage-list="">
      {STORAGE_ITEMS.map((item) => (
        <li key={item.id} className="flex flex-col gap-1" data-storage-item={item.key}>
          <p className="m-0">
            <code dir="ltr" className="font-semibold">
              {item.key}
            </code>{' '}
            <span className="text-muted">({t(item.kind)}, {item.essential ? t('essential') : t('optional')})</span>
          </p>
          <p className="m-0">{t(`purpose.${item.id}`)}</p>
        </li>
      ))}
    </ul>
  );
}
