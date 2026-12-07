// Each room owns its own selection, pagination and rendering.
import { makeInvestViews } from './invest.js';
import { makeOperations } from './operations.js';
import { makeSports } from './sports.js';
import { makeStudy } from './study.js';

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
