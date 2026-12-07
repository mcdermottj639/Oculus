// Each room owns its own selection, pagination and rendering.
import { makeInvestViews } from './invest.js?v=66a2563';
import { makeOperations } from './operations.js?v=66a2563';
import { makeSports } from './sports.js?v=66a2563';
import { makeStudy } from './study.js?v=66a2563';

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
