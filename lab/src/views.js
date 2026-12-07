// Each room owns its own selection, pagination and rendering.
import { makeInvestViews } from './invest.js?v=6d7312e';
import { makeOperations } from './operations.js?v=6d7312e';
import { makeSports } from './sports.js?v=6d7312e';
import { makeStudy } from './study.js?v=6d7312e';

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
