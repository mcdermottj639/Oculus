// Each room owns its own selection, pagination and rendering.
import { makeInvestViews } from './invest.js?v=42498d9';
import { makeOperations } from './operations.js?v=42498d9';
import { makeSports } from './sports.js?v=42498d9';
import { makeStudy } from './study.js?v=42498d9';

export function makeViews(context) {
  const investments = makeInvestViews(context);
  return {
    ...investments.views,
    tickerText: investments.tickerText,
    ...makeOperations(context),
    ...makeSports(context),
    ...makeStudy(context),
  };
}
