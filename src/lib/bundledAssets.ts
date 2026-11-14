import hero99bImg from '../assets/images/mu_classic_99b_hero_1794594850590.jpg';
import heroSeasonXImg from '../assets/images/mu_launcher_hero_1794593914592.jpg';
import heroS6Img from '../assets/images/mu_season6_hero_1794594850943.jpg';
import type { ServerProfile } from './types';

const BUNDLED_HERO_BY_ASSET: Record<string, string> = {
  'hero_seasonx.jpg': heroSeasonXImg,
  'hero_99b.jpg': hero99bImg,
  'hero_s6.jpg': heroS6Img,
};

export function resolveServerHeroImage(server: Pick<ServerProfile, 'heroAssetName' | 'heroImageUrl'>): string {
  if (server.heroAssetName && BUNDLED_HERO_BY_ASSET[server.heroAssetName]) {
    return BUNDLED_HERO_BY_ASSET[server.heroAssetName];
  }
  return server.heroImageUrl;
}
