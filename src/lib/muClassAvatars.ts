import alchemistAvatar from '../assets/images/classes/alchemist.jpg';
import crusaderAvatar from '../assets/images/classes/crusader.jpg';
import darkKnightAvatar from '../assets/images/classes/dark-knight.jpg';
import darkLordAvatar from '../assets/images/classes/dark-lord.jpg';
import darkWizardAvatar from '../assets/images/classes/dark-wizard.jpg';
import fairyElfAvatar from '../assets/images/classes/fairy-elf.jpg';
import growLancerAvatar from '../assets/images/classes/grow-lancer.jpg';
import gunCrusherAvatar from '../assets/images/classes/gun-crusher.jpg';
import illusionKnightAvatar from '../assets/images/classes/illusion-knight.jpg';
import lemuriaMageAvatar from '../assets/images/classes/lemuria-mage.jpg';
import magicGladiatorAvatar from '../assets/images/classes/magic-gladiator.jpg';
import rageFighterAvatar from '../assets/images/classes/rage-fighter.jpg';
import runeWizardAvatar from '../assets/images/classes/rune-wizard.jpg';
import slayerAvatar from '../assets/images/classes/slayer.jpg';
import summonerAvatar from '../assets/images/classes/summoner.jpg';
import whiteWizardAvatar from '../assets/images/classes/white-wizard.jpg';
import { type MuClassId, resolveMuClassId } from './muClasses';

export const MU_CLASS_AVATARS: Record<MuClassId, string> = {
  'dark-wizard': darkWizardAvatar,
  'dark-knight': darkKnightAvatar,
  'fairy-elf': fairyElfAvatar,
  'magic-gladiator': magicGladiatorAvatar,
  'dark-lord': darkLordAvatar,
  summoner: summonerAvatar,
  'rage-fighter': rageFighterAvatar,
  'grow-lancer': growLancerAvatar,
  'rune-wizard': runeWizardAvatar,
  slayer: slayerAvatar,
  'gun-crusher': gunCrusherAvatar,
  'white-wizard': whiteWizardAvatar,
  'lemuria-mage': lemuriaMageAvatar,
  'illusion-knight': illusionKnightAvatar,
  alchemist: alchemistAvatar,
  crusader: crusaderAvatar,
};

export function getMuClassAvatar(
  id?: string | null,
  classLabel?: string | null,
  author?: string | null
): string {
  const resolved = resolveMuClassId(id, classLabel, author);
  return MU_CLASS_AVATARS[resolved];
}
