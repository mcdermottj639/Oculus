// Each room owns its own selection, pagination and rendering.
import { makeInvestViews } from './invest.js?v=d37569e';
import { makeOperations } from './operations.js?v=d37569e';
import { makeSports } from './sports.js?v=d37569e';
import { makeStudy } from './study.js?v=d37569e';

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
