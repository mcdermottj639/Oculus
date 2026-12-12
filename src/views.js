// Each room owns its own selection, pagination and rendering.
import { makeInvestViews } from './invest.js?v=cc11436';
import { makeOperations } from './operations.js?v=cc11436';
import { makeSports } from './sports.js?v=cc11436';
import { makeStudy } from './study.js?v=cc11436';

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
