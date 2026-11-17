import hero99bImg from '../assets/images/mu_classic_99b_hero_1794594850590.jpg';
import crestImg from '../assets/images/mu_class_emblem_1794593915292.jpg';
import heroSeasonXImg from '../assets/images/mu_launcher_hero_1794593914592.jpg';
import heroS6Img from '../assets/images/mu_season6_hero_1794594850943.jpg';
import siegeImg from '../assets/images/mu_siege_banner_1794593915627.jpg';
import { MU_CLASS_AVATARS } from './muClassAvatars';
import { MU_CHARACTER_CLASSES } from './muClasses';
import type { ServerProfile } from './types';

const CLASS_BUNDLED_ASSETS: Record<string, string> = Object.fromEntries(
  MU_CHARACTER_CLASSES.map((cls) => [cls.assetName, MU_CLASS_AVATARS[cls.id]])
);

export const BUNDLED_LAUNCHER_ASSETS: Record<string, string> = {
  'hero_seasonx.jpg': heroSeasonXImg,
  'hero_99b.jpg': hero99bImg,
  'hero_s6.jpg': heroS6Img,
  'crest.jpg': crestImg,
  'siege.jpg': siegeImg,
  'logo_zendamu.png': '/assets/aistudio/Caballero_Alado_del_Emblema_ZENDA_MU_eceffcc0.png',
  'bg_castles.png': '/assets/aistudio/bg_castles.png',
  'bg_image_launcher_d0058289.jpg': '/assets/aistudio/bg_image_launcher_d0058289.jpg',
  ...CLASS_BUNDLED_ASSETS,
};

export function resolveServerHeroImage(server: Pick<ServerProfile, 'heroAssetName' | 'heroImageUrl'>): string {
  if (server.heroAssetName && BUNDLED_LAUNCHER_ASSETS[server.heroAssetName]) {
    return BUNDLED_LAUNCHER_ASSETS[server.heroAssetName];
  }
  return server.heroImageUrl;
}
