// Each room owns its own selection, pagination and rendering.
import { makeInvestViews } from './invest.js?v=e4bf32d';
import { makeOperations } from './operations.js?v=e4bf32d';
import { makeSports } from './sports.js?v=e4bf32d';
import { makeStudy } from './study.js?v=e4bf32d';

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
