import React from 'react';
import {
  BookOpen,
  Image as ImageIcon,
  Layers,
  ListTree,
  MapPin,
  Megaphone,
  MessageCircleQuestion,
  Newspaper,
  PlaySquare,
  Search,
  ShoppingBag,
  Sparkles,
  Star,
} from 'lucide-react';
import { featureLabel, isNoteworthyFeature } from '../lib/format';
import { useI18n } from '../i18n/I18nProvider';

function iconFor(key: string) {
  if (key.startsWith('ai_overview')) return Sparkles;
  if (key === 'featured_snippet' || key === 'review' || key === 'reviews') return Star;
  if (key === 'people_also_ask') return MessageCircleQuestion;
  if (key === 'related_searches' || key === 'people_also_search' || key === 'find_results_on') return Search;
  if (key === 'local_pack' || key === 'map' || key === 'local_services') return MapPin;
  if (key.startsWith('paid')) return Megaphone;
  if (key === 'video' || key === 'video_th' || key === 'short_videos') return PlaySquare;
  if (key === 'images' || key === 'image' || key === 'image_th') return ImageIcon;
  if (key === 'shopping' || key === 'organic_shopping' || key === 'popular_products') return ShoppingBag;
  if (key === 'top_stories' || key === 'news') return Newspaper;
  if (key.startsWith('knowledge')) return BookOpen;
  if (key === 'sitelink') return ListTree;
  return Layers;
}

interface Props {
  features: string[];
  max?: number;
  size?: 'sm' | 'md';
  includeOrganic?: boolean;
  className?: string;
}

export function SerpFeatureChips({ features, max, size = 'sm', includeOrganic = false, className = '' }: Props) {
  const { t } = useI18n();
  const unique: string[] = [];
  for (const feature of features) {
    if (!includeOrganic && !isNoteworthyFeature(feature)) continue;
    if (!unique.includes(feature)) unique.push(feature);
  }
  if (!unique.length) return <span className="text-[12px] text-muted-2">{t('None detected')}</span>;
  const visible = typeof max === 'number' ? unique.slice(0, max) : unique;
  const hidden = unique.length - visible.length;
  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`}>
      {visible.map((feature) => {
        const Icon = iconFor(feature);
        return (
          <span
            key={feature}
            title={featureLabel(feature)}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-surface-2 font-medium text-ink-2 ${
              size === 'sm' ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-[12px]'
            }`}
          >
            <Icon size={size === 'sm' ? 11 : 13} strokeWidth={2} className="text-ink-3" />
            {featureLabel(feature)}
          </span>
        );
      })}
      {hidden > 0 ? (
        <span
          title={unique.slice(visible.length).map(featureLabel).join(', ')}
          className={`inline-flex items-center rounded-lg border border-line bg-surface px-2 py-1 font-medium text-muted ${size === 'sm' ? 'text-[11px]' : 'text-[12px]'}`}
        >
          +{hidden}
        </span>
      ) : null}
    </div>
  );
}
