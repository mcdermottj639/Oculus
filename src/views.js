// Each room owns its own selection, pagination and rendering.
import { makeInvestViews } from './invest.js?v=248419d';
import { makeOperations } from './operations.js?v=248419d';
import { makeSports } from './sports.js?v=248419d';
import { makeStudy } from './study.js?v=248419d';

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
