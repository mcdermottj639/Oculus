// Each room owns its own selection, pagination and rendering.
import { makeInvestViews } from './invest.js?v=e8d327f';
import { makeOperations } from './operations.js?v=e8d327f';
import { makeSports } from './sports.js?v=e8d327f';
import { makeStudy } from './study.js?v=e8d327f';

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
