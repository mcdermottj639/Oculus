// Each room owns its own selection, pagination and rendering.
import { makeInvestViews } from './invest.js?v=c2c8bde';
import { makeOperations } from './operations.js?v=c2c8bde';
import { makeSports } from './sports.js?v=c2c8bde';
import { makeStudy } from './study.js?v=c2c8bde';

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
