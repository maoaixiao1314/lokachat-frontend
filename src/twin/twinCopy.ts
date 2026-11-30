import type { Dilemma, RegistrationForm, Stage } from "../api/twin";
import { lang, tr } from "../i18n";

const AGE_NAMES: Record<string, string> = {
  "20s": "20–29 岁", "30s": "30–39 岁", "40s": "40–49 岁", "50+": "50 岁及以上",
};

const FIELD_NAMES: Record<string, string> = {
  "做研究": "Research", "写代码": "Software development", "做产品": "Product development",
  "创业": "Entrepreneurship", "投资交易": "Investing and trading", "做药 / 做科学": "Medicine or science",
  "读博 / 读书": "Graduate study or school", "运营 / 销售": "Operations or sales",
};

const DILEMMA_QUESTIONS: Record<string, string> = {
  ship_vs_polish: "It is ready to ship at 70%. Getting to 90% will take a month.",
  finish_vs_stop: "Three months in, you start to think the direction might be wrong.",
  hold_vs_explore: "A more interesting opportunity comes up before you finish what you are working on.",
  self_vs_others: "You think you are right, but nobody agrees.",
};

const DILEMMA_OPTIONS: Record<string, string> = {
  ship: "Ship now", polish: "Polish it first",
  finish: "Finish it first", stop: "Stop now",
  hold: "Finish the current work", explore: "Try the new opportunity",
  self: "Trust my judgment", others: "Think it over",
};

const REGISTRATION_COPY = {
  dilemmas: "A few choices, with no right answers",
  quiet: "When should it leave you alone?",
  quiet_placeholder: "After 10 p.m., and Wednesday afternoons while I’m in a meeting",
};

const STAGES = [
  ["刚认识", "Getting acquainted", "它只问，不下判断。你回答一次，它就学一次。", "It asks questions and learns from your answers."],
  ["有点谱", "Finding its footing", "它开始给出判断，也会说明它还在学。", "It starts to make judgments and tells you it is still learning."],
  ["站得住", "Established", "它可以正常给出判断。", "It can make judgments without a learning notice."],
  ["够格", "Ready to share", "它的战绩可以给别人看。", "Its track record can be shared."],
] as const;

/** Display labels follow the UI language; registration still submits the canonical bands and option IDs. */
export function bandLabel(value: string, age = false): string {
  if (age) return lang() === "zh" ? AGE_NAMES[value] ?? value : value;
  if (lang() === "zh" || !value.includes("年")) return value;
  if (value === "<1年") return "Under 1 year";
  return value.replace("年+", "+ years").replace("年", " years");
}

export function fieldLabel(value: string): string {
  return lang() === "en" ? FIELD_NAMES[value] ?? value : value;
}

export function dilemmaQuestion(dilemma: Dilemma): string {
  return lang() === "en" ? DILEMMA_QUESTIONS[dilemma.id] ?? dilemma.text : dilemma.text;
}

export function dilemmaOption(option: Dilemma["options"][number]): string {
  return lang() === "en" ? DILEMMA_OPTIONS[option.id] ?? option.label : option.label;
}

export function registrationCopy(form: RegistrationForm, key: keyof typeof REGISTRATION_COPY): string {
  return tr(form.copy[key], REGISTRATION_COPY[key]);
}

export function stageCopy(stage: Stage): { name: string; description: string } {
  const labels = STAGES[stage.level];
  return labels
    ? { name: tr(labels[0], labels[1]), description: tr(labels[2], labels[3]) }
    : { name: stage.name, description: stage.says };
}
