/**
 * Extensible Twin Capability (Skill) Registry for LokaChat Studio.
 *
 * Keeps the global composer open to future Twin abilities (scheduling,
 * briefings, follow-ups, etc.) instead of hardcoding people-finding
 * sub-categories into the global input bar.
 */

export type TwinSkillId = 'auto' | 'people' | 'schedule' | 'briefing';

export interface TwinSkillDefinition {
  id: TwinSkillId;
  name: string;
  shortLabel: string;
  description: string;
  status: 'active' | 'coming_soon';
  placeholderHint?: string;
}

export const TWIN_SKILLS: ReadonlyArray<TwinSkillDefinition> = [
  {
    id: 'auto',
    name: '自动调度',
    shortLabel: '能力',
    description: '直接像对真人助理说话，分身自动识别意图',
    status: 'active',
  },
  {
    id: 'people',
    name: '找人引荐',
    shortLabel: '找人引荐',
    description: '跨圈层双盲找人，先聊 4 轮核验再交给你拍板',
    status: 'active',
    placeholderHint: '描述你想认识的人（投资人 / 买方 / 人才 / 联创 / 并购 / 专家）…',
  },
  {
    id: 'schedule',
    name: '日程协调',
    shortLabel: '日程协调',
    description: '邮件抄送分身，自动帮双方对齐会面时间',
    status: 'coming_soon',
  },
  {
    id: 'briefing',
    name: '动态追踪',
    shortLabel: '动态追踪',
    description: '持续关注目标人脉与行业关键变化并提醒你',
    status: 'coming_soon',
  },
];

export function getTwinSkill(id: TwinSkillId): TwinSkillDefinition {
  return TWIN_SKILLS.find((s) => s.id === id) || TWIN_SKILLS[0];
}
