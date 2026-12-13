export const themes = [
  { id: "aurora", name: "极光雪镇", detail: "粉雪松枝 · 流金相框", accent: "#ffe3a0", secondary: "#ffadbf", glow: "#25485c", glass: "#922846", metal: "#ffc165", floor: "#ffc993" },
  { id: "prism", name: "棱镜档案", detail: "玻璃切片 · 光廊展开", accent: "#abefff", secondary: "#826df1", glow: "#162849", glass: "#2b5782", metal: "#7896b9", floor: "#5787bf" },
  { id: "film", name: "胶片放映机", detail: "琥珀胶卷 · 螺旋放映", accent: "#ffd594", secondary: "#fe7041", glow: "#422318", glass: "#5b3225", metal: "#b48756", floor: "#b77341" },
  { id: "paper", name: "纸雕冬夜", detail: "折纸树冠 · 立体书页", accent: "#ffe4c7", secondary: "#e47493", glow: "#3a2637", glass: "#553143", metal: "#d59a8e", floor: "#a16f8d" },
  { id: "chrome", name: "液态铬", detail: "液态金属 · 镜面剥离", accent: "#e0cdff", secondary: "#757dff", glow: "#2c2050", glass: "#6d5e8a", metal: "#b1a6de", floor: "#8270be" },
] as const;

export type Theme = (typeof themes)[number];
export type ThemeId = Theme["id"];
