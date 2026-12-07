// Each room owns its own selection, pagination and rendering.
import { makeInvestViews } from './invest.js?v=b46b325';
import { makeOperations } from './operations.js?v=b46b325';
import { makeSports } from './sports.js?v=b46b325';
import { makeStudy } from './study.js?v=b46b325';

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
