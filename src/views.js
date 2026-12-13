// Each room owns its own selection, pagination and rendering.
import { makeInvestViews } from './invest.js?v=313f34e';
import { makeOperations } from './operations.js?v=313f34e';
import { makeSports } from './sports.js?v=313f34e';
import { makeStudy } from './study.js?v=313f34e';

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
