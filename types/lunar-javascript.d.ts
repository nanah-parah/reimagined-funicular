// lunar-javascript 는 타입 파일이 없다. 사주 계산(lib/platform/saju.ts)에 쓰는 것만 적는다.
declare module "lunar-javascript" {
  export interface JieQi {
    getName(): string;
    getSolar(): LunarSolar;
  }
  export interface LunarDay {
    getYearInGanZhiExact(): string;
    getMonthInGanZhiExact(): string;
    getPrevJie(wholeDay?: boolean): JieQi;
    getNextJie(wholeDay?: boolean): JieQi;
  }
  export interface LunarSolar {
    getYear(): number;
    getMonth(): number;
    getDay(): number;
    getHour(): number;
    getMinute(): number;
    getSecond(): number;
    getLunar(): LunarDay;
  }
  export const Solar: {
    fromYmdHms(y: number, m: number, d: number, h: number, mi: number, s: number): LunarSolar;
  };
}
