// Each room owns its own selection, pagination and rendering.
import { makeInvestViews } from './invest.js?v=f9e3dc2';
import { makeOperations } from './operations.js?v=f9e3dc2';
import { makeSports } from './sports.js?v=f9e3dc2';
import { makeStudy } from './study.js?v=f9e3dc2';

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
