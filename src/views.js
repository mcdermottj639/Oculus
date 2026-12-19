// Each room owns its own selection, pagination and rendering.
import { makeInvestViews } from './invest.js?v=f4e0949';
import { makeOperations } from './operations.js?v=f4e0949';
import { makeSports } from './sports.js?v=f4e0949';
import { makeStudy } from './study.js?v=f4e0949';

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
