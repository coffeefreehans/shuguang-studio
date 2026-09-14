/** 营销节点日历（公历固定节日与电商大促，供内容日历提示）。 */
export interface Festival {
  month: number;
  day: number;
  name: string;
}

export const FESTIVALS: Festival[] = [
  { month: 1, day: 1, name: "元旦" },
  { month: 2, day: 14, name: "情人节" },
  { month: 3, day: 8, name: "女神节" },
  { month: 4, day: 1, name: "愚人节" },
  { month: 5, day: 1, name: "劳动节" },
  { month: 5, day: 20, name: "520" },
  { month: 6, day: 1, name: "儿童节" },
  { month: 6, day: 18, name: "618大促" },
  { month: 8, day: 18, name: "818嗨购" },
  { month: 9, day: 1, name: "开学季" },
  { month: 10, day: 1, name: "国庆黄金周" },
  { month: 11, day: 11, name: "双11" },
  { month: 12, day: 12, name: "双12" },
  { month: 12, day: 25, name: "圣诞节" },
  { month: 12, day: 31, name: "跨年" },
];

export function festivalOfMonth(month: number): Festival[] {
  return FESTIVALS.filter((f) => f.month === month);
}
