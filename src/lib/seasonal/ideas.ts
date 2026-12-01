export interface SeasonalProjectIdea {
  title: string;
  description: string;
  firstStep: string;
}

export const seasonalProjectIdeas: SeasonalProjectIdea[] = [
  {
    title: "A one-page portfolio",
    description: "Show one project clearly, explain what you learned, and make it easy to share.",
    firstStep: "Write a short introduction and choose one project to feature.",
  },
  {
    title: "A study sprint planner",
    description: "Turn a learning goal into a small weekly plan with visible progress.",
    firstStep: "Choose one skill and split it into three short practice sessions.",
  },
  {
    title: "A simple budget dashboard",
    description: "Track a few spending categories and compare planned costs with actual totals.",
    firstStep: "List four monthly categories and sketch how you would summarize them.",
  },
  {
    title: "A local discovery guide",
    description: "Create a compact guide to useful places, services, or opportunities nearby.",
    firstStep: "Pick one neighborhood and write down five places worth featuring.",
  },
];