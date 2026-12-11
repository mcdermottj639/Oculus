// Each room owns its own selection, pagination and rendering.
import { makeInvestViews } from './invest.js?v=bd9fe27';
import { makeOperations } from './operations.js?v=bd9fe27';
import { makeSports } from './sports.js?v=bd9fe27';
import { makeStudy } from './study.js?v=bd9fe27';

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
